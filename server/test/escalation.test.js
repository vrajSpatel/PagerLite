import { config } from '../src/config.js';
import { db } from '../src/db.js';
import { pageForgottenIncidents, startEscalationWorker } from '../src/escalation.js';
import { escalations } from '../src/queues.js';
import { alert, api, close, eventsOf, reset, sendAlerts, waitFor } from './helpers.js';

const PRIMARY = 'Paged Maya (primary)';
const SECONDARY = 'Paged Liam (secondary)';
const CHANNEL = 'Paged the Storefront team channel';

let team;
let worker;

beforeEach(async () => {
  team = await reset();
  await db.team.update({ where: { id: team.id }, data: { escalateAfterSec: 1 } });
  worker = startEscalationWorker();
  await worker.waitUntilReady();
});
afterEach(async () => {
  config.escalation = true;
  await worker.close();
});
afterAll(close);

const openIncident = async () => {
  await sendAlerts([alert()]);
  return (await db.incident.findFirst()).id;
};
const paged = (id, count) =>
  waitFor(async () => {
    const pages = await eventsOf(id, 'paged');
    return pages.length >= count && pages;
  });

test('pages the primary, then the secondary, then the team channel', async () => {
  const id = await openIncident();

  expect(await paged(id, 3)).toEqual([PRIMARY, SECONDARY, CHANNEL]);
});

test('stops after an acknowledge', async () => {
  const id = await openIncident();
  await paged(id, 1);
  await api.post(`/api/incidents/${id}/acknowledge`).send({ userId: team.members[0].id });

  await waitFor(async () => (await escalations.getDelayedCount()) === 0);
  await waitFor(async () => (await escalations.getActiveCount()) === 0);
  expect(await eventsOf(id, 'paged')).toEqual([PRIMARY]);
});

test('a timer that ran out while the server was down fires after the restart', async () => {
  const id = await openIncident();
  await paged(id, 1);
  await worker.close();
  await new Promise((resolve) => setTimeout(resolve, 1200));
  expect(await eventsOf(id, 'paged')).toEqual([PRIMARY]);

  worker = startEscalationWorker();
  expect(await paged(id, 2)).toEqual([PRIMARY, SECONDARY]);
});

test('an incident saved without a page gets one at startup', async () => {
  await worker.close();
  const id = await openIncident();
  await escalations.obliterate({ force: true });

  worker = startEscalationWorker();
  await pageForgottenIncidents();
  expect(await paged(id, 1)).toEqual([PRIMARY]);
});

test('only the primary is paged when escalation is off', async () => {
  config.escalation = false;
  const id = await openIncident();
  await paged(id, 1);

  expect(await escalations.getDelayedCount()).toBe(0);
});
