// Breaks the demo services three times and plays the on-call team, first with
// deduplication and escalation, then without. Needs PagerLite running in Docker.
import { execSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { breakIt } from '../demo/chaos.js';

const API = 'http://localhost:4100/api';

// How the pretend team behaves, in seconds
const ESCALATE_AFTER = 20;
const REACTION = 10; // from seeing a page to acknowledging it
const READING = 10; // from acknowledging to running the runbook step
const NOTICES_ALONE = 60; // someone who missed a page and gets no second one

// "missed" is how many pages go unanswered: 1 means the primary sleeps, 2 means the backup too
const drills = [
  { name: 'Orders API down', service: 'orders', outage: 'orders-down', fix: 'restart-orders', missed: 0 },
  { name: 'Payments slow', service: 'payments', outage: 'payments-slow', fix: 'clear-payments-cache', missed: 1 },
  { name: 'Disk filling up', service: 'orders', outage: 'disk-full', fix: 'delete-old-order-logs', missed: 2 },
];

async function call(method, path, body) {
  const response = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path}: ${text}`);
  return text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : null;
}

const ms = (seconds) => seconds * 1000;
const seconds = (from, to) => Math.round((to - from) / 1000);
const pagesOf = (incident) => incident.events.filter((e) => e.type === 'paged').map((e) => new Date(e.createdAt));

async function runDrill({ name, service, outage, fix, missed }) {
  const { open } = await call('GET', '/incidents');
  if (open.length > 0) throw new Error('Resolve the open incidents before starting a drill');

  const before = await call('GET', '/summary');
  const teams = await call('GET', '/teams');
  const { members, onCall } = teams.find((team) => team.services.some((s) => s.name === service));
  const team = [onCall.primary, onCall.secondary, ...members];
  const sleeping = team.slice(0, missed).map((m) => m.id);
  const started = new Date();
  await breakIt(outage);

  const ids = new Set();
  let acknowledged = null;
  let responder;
  let fixed = false;
  while (seconds(started, new Date()) < 300) {
    await sleep(1000);
    const incidents = (await call('GET', '/incidents')).open;
    incidents.forEach((incident) => ids.add(incident.id));
    if (ids.size > 0 && incidents.length === 0) break;

    if (!acknowledged && incidents.length > 0) {
      const pages = pagesOf(await call('GET', `/incidents/${Math.min(...ids)}`));
      const reactsAt = pages[missed] ? +pages[missed] + ms(REACTION) : +pages[0] + ms(NOTICES_ALONE);
      if (Date.now() < reactsAt || pages.length === 0) continue;
      acknowledged = new Date();
      // Whoever the last page reached, or the primary who woke up and found it
      responder = pages[missed] ? team.find((m) => !sleeping.includes(m.id)) : onCall.primary;
    }
    // Without deduplication there is a new incident to acknowledge every few seconds
    for (const { id, status } of incidents) {
      if (acknowledged && status === 'TRIGGERED') {
        await call('POST', `/incidents/${id}/acknowledge`, { userId: responder.id });
      }
    }
    if (acknowledged && !fixed && Date.now() > +acknowledged + ms(READING)) {
      fixed = true;
      await call('POST', `/incidents/${Math.min(...ids)}/runbook`, { action: fix, userId: responder.id });
    }
  }

  const all = await Promise.all([...ids].map((id) => call('GET', `/incidents/${id}`)));
  if (all.length === 0 || all.some((i) => i.status !== 'RESOLVED')) throw new Error(`${name} did not finish in 5 minutes`);
  if (all.some((i) => !i.postmortem)) throw new Error(`${name} has no postmortem`);

  const after = await call('GET', '/summary');
  const pages = all.flatMap(pagesOf).sort((a, b) => a - b);
  return {
    name,
    alerts: after.rawAlerts - before.rawAlerts,
    incidents: all.length,
    pages: pages.length,
    toPage: seconds(started, pages[0]),
    toAck: seconds(pages[0], acknowledged),
    toResolve: seconds(started, Math.max(...all.map((i) => new Date(i.resolvedAt)))),
  };
}

async function restartServer(setting) {
  execSync('docker compose up -d --wait server', {
    env: { ...process.env, DEDUP: setting, ESCALATION: setting },
    stdio: 'ignore',
  });
  // Docker can report healthy a moment before the port answers from outside
  for (let tries = 0; tries < 30; tries++) {
    await sleep(1000);
    if (await call('GET', '/summary').catch(() => null)) return;
  }
  throw new Error('The server did not come back');
}

async function runAll(setting) {
  await restartServer(setting);
  console.log(`\nDeduplication and escalation ${setting}\n`);
  console.log('| Drill | Raw alerts | Incidents | Pages sent | Time to page | Time to acknowledge | Time to resolve |');
  console.log('|---|---|---|---|---|---|---|');
  for (const drill of drills) {
    const r = await runDrill(drill);
    console.log(
      `| ${r.name} | ${r.alerts} | ${r.incidents} | ${r.pages} | ${r.toPage} s | ${r.toAck} s | ${r.toResolve} s |`,
    );
  }
}

const teams = await call('GET', '/teams');
try {
  for (const team of teams) await call('PATCH', `/teams/${team.id}`, { escalateAfterSec: ESCALATE_AFTER });
  await runAll('on');
  await runAll('off');
} finally {
  await restartServer('on');
  for (const team of teams) {
    await call('PATCH', `/teams/${team.id}`, { escalateAfterSec: team.escalateAfterSec });
  }
}
