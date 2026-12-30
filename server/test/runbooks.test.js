import http from 'node:http';
import { db } from '../src/db.js';
import { parseRunbook, startRunbookWorker } from '../src/runbooks.js';
import { alert, api, close, reset, sendAlerts, waitFor } from './helpers.js';

const orders = http.createServer((req, res) => res.end(`${req.method} ${req.url}`));
await new Promise((resolve) => orders.listen(4199, resolve));

let maya;
let id;
let worker;

beforeEach(async () => {
  [maya] = (await reset()).members;
  await sendAlerts([alert({ alertname: 'DiskFillingUp', volume: 'order-logs' })]);
  id = (await db.incident.findFirst()).id;
  worker = startRunbookWorker();
  await worker.waitUntilReady();
});
afterEach(() => worker.close());
afterAll(async () => {
  orders.close();
  await close();
});

const run = (action) => api.post(`/api/incidents/${id}/runbook`).send({ action, userId: maya.id });
const runEvent = () => waitFor(() => db.event.findFirst({ where: { incidentId: id, type: 'runbook' } }));

test('only steps on the allow-list become buttons', () => {
  const { steps, markdown } = parseRunbook('- [run:restart-orders] Restart\n- [run:rm-rf] Delete it all\n- [run:toString] Hm');

  expect(steps).toEqual([{ action: 'restart-orders', label: 'Restart' }]);
  expect(markdown).toBe('- Restart\n- Delete it all\n- Hm');
});

test('a step records who ran it and the output', async () => {
  await run('delete-old-order-logs').expect(202);

  expect(await runEvent()).toMatchObject({
    message: 'Maya ran "Delete the old order logs"',
    output: 'POST /admin/delete-old-logs',
    userId: maya.id,
  });
});

test('a failing step is recorded too', async () => {
  await new Promise((resolve) => orders.close(resolve));
  await run('delete-old-order-logs').expect(202);

  expect((await runEvent()).message).toBe('Maya ran "Delete the old order logs", it failed');
});

test.each(['restart-orders', 'rm -rf /', undefined])('refuses %s, which is not in this runbook', async (action) => {
  await run(action).expect(403);
});

test('an alert name cannot reach files outside the runbook folder', async () => {
  await sendAlerts([alert({ alertname: '../README' })]);
  const { id: other } = await db.incident.findFirst({ where: { alertName: '../README' } });

  expect((await api.get(`/api/incidents/${other}`)).body.runbook).toEqual({ markdown: null, steps: [] });
});
