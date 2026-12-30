import { readFile } from 'node:fs/promises';
import { Worker } from 'bullmq';
import { actions } from './actions.js';
import { HttpError } from './errors.js';
import { addEvent, getIncident } from './incidents.js';
import { connection, runbookRuns } from './queues.js';

const FOLDER = new URL('../../runbooks/', import.meta.url);

// A line like "- [run:restart-orders] Restart the orders container" becomes a button
const STEP = /^- \[run:([\w-]+)\] (.+)$/gm;

export function parseRunbook(markdown) {
  const steps = [...markdown.matchAll(STEP)]
    .map(([, action, label]) => ({ action, label }))
    .filter((step) => Object.hasOwn(actions, step.action));
  return { markdown: markdown.replace(STEP, '- $2'), steps };
}

export async function getRunbook(alertName) {
  // The name comes from an alert, so don't let it point outside the folder
  if (!/^\w+$/.test(alertName)) return { markdown: null, steps: [] };
  try {
    return parseRunbook(await readFile(new URL(`${alertName}.md`, FOLDER), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return { markdown: null, steps: [] };
    throw error;
  }
}

export async function queueStep(incidentId, action, user) {
  const incident = await getIncident(incidentId);
  if (incident.status === 'RESOLVED') throw new HttpError(409, 'Incident is already resolved');

  const { steps } = await getRunbook(incident.alertName);
  const step = steps.find((s) => s.action === action);
  if (!step) throw new HttpError(403, 'That step is not in the runbook for this alert');

  await runbookRuns.add('run', { incidentId, ...step, userId: user.id, userName: user.name });
}

export async function runAction({ incidentId, action, label, userId, userName }) {
  let output;
  let failed = false;
  try {
    output = await actions[action]();
  } catch (error) {
    output = error.message;
    failed = true;
  }
  await addEvent(incidentId, 'runbook', `${userName} ran "${label}"${failed ? ', it failed' : ''}`, { userId, output });
}

export const startRunbookWorker = () => new Worker('runbooks', (job) => runAction(job.data), { connection });
