import { Worker } from 'bullmq';
import { config } from './config.js';
import { db } from './db.js';
import { sendDiscordPage } from './discord.js';
import { addEvent } from './incidents.js';
import { whoIsOnCall } from './oncall.js';
import { connection, escalations } from './queues.js';

const LEVELS = ['primary', 'secondary', 'team channel'];

// Timers are delayed BullMQ jobs stored in Redis, so they survive a server restart.
// The job id makes sure a step is never queued twice.
const schedule = (incidentId, level, delay = 0) =>
  escalations.add('page', { incidentId, level }, { delay, jobId: `incident-${incidentId}-level-${level}` });

export const startEscalation = (incidentId) => schedule(incidentId, 0);

// Covers a crash between saving an incident and queueing its first page
export async function pageForgottenIncidents() {
  const forgotten = await db.incident.findMany({
    where: { status: 'TRIGGERED', events: { none: { type: 'paged' } } },
  });
  for (const { id } of forgotten) await startEscalation(id);
}

export async function runStep({ incidentId, level }) {
  const incident = await db.incident.findUnique({
    where: { id: incidentId },
    include: { service: { include: { team: { include: { members: true, overrides: true } } } } },
  });
  if (incident?.status !== 'TRIGGERED') return;

  const { team } = incident.service;
  // Queue the next step first, so a failed Discord call can't stop the escalation
  if (config.escalation && level < LEVELS.length - 1) {
    await schedule(incidentId, level + 1, team.escalateAfterSec * 1000);
  }

  const person = whoIsOnCall(team)[LEVELS[level]];
  await sendDiscordPage(incident, person);
  await addEvent(
    incidentId,
    'paged',
    person ? `Paged ${person.name} (${LEVELS[level]})` : `Paged the ${team.name} team channel`,
    { userId: person?.id },
  );
}

export function startEscalationWorker() {
  const worker = new Worker('escalations', (job) => runStep(job.data), { connection, concurrency: 5 });
  worker.on('failed', (job, error) => console.error(`Page for incident ${job?.data.incidentId} failed:`, error.message));
  return worker;
}
