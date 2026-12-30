import { db } from '../src/db.js';
import { alert, api, close, eventsOf, reset, sendAlerts } from './helpers.js';

beforeEach(reset);
afterAll(close);

const generic = (body) => api.post('/alerts/generic').set('Authorization', 'Bearer test-secret').send(body);

test('rejects a wrong or missing secret', async () => {
  expect((await sendAlerts([alert()], 'wrong')).status).toBe(401);
  expect((await api.post('/alerts/generic').send({})).status).toBe(401);
  expect(await db.incident.count()).toBe(0);
});

test('repeats join the open incident', async () => {
  for (let i = 0; i < 4; i++) await sendAlerts([alert()]).expect(202);

  expect((await api.get('/api/summary')).body).toEqual({ rawAlerts: 4, incidents: 1 });
});

test('alerts arriving together still open one incident', async () => {
  const responses = await Promise.all(Array.from({ length: 10 }, () => sendAlerts([alert()])));

  expect(responses.every((r) => r.status === 202)).toBe(true);
  expect((await api.get('/api/summary')).body).toEqual({ rawAlerts: 10, incidents: 1 });
});

test('a key label splits incidents, other labels do not', async () => {
  await sendAlerts([alert({ method: 'card' }), alert({ method: 'paypal' }), alert({ instance: 'orders:2' })]);

  expect(await db.incident.count()).toBe(2);
});

test('a worse alert raises the severity, a milder one leaves it', async () => {
  await sendAlerts([alert({ severity: 'info' })]);
  await sendAlerts([alert({ severity: 'critical' })]);
  await sendAlerts([alert({ severity: 'warning' })]);

  const incident = await db.incident.findFirst();
  expect(incident.severity).toBe('SEV1');
  expect(await eventsOf(incident.id, 'severity')).toEqual(['Severity raised from SEV3 to SEV1']);
});

test('the incident resolves when its last alert clears', async () => {
  await sendAlerts([alert({ method: 'card' }), alert({ method: 'paypal' })]);

  await sendAlerts([alert({ method: 'card', status: 'resolved' })]);
  expect((await db.incident.findFirst()).status).toBe('TRIGGERED');

  await sendAlerts([alert({ method: 'paypal', status: 'resolved' })]);
  const incident = await db.incident.findFirst();
  expect(incident.status).toBe('RESOLVED');
  expect(incident.postmortem).toContain('# Postmortem: Orders API is down');
});

test('the same problem after a resolve is a new incident', async () => {
  await sendAlerts([alert()]);
  await sendAlerts([alert({ status: 'resolved' })]);
  await sendAlerts([alert()]);

  expect(await db.incident.count()).toBe(2);
});

test('generic alerts open incidents, also for unknown services', async () => {
  const body = { service: 'search', severity: 'SEV2', summary: 'Search is empty' };
  const { body: result } = await generic(body).expect(202);

  const incident = await db.incident.findUnique({ where: { id: result.incidentId }, include: { service: true } });
  expect(incident.service.name).toBe('search');

  await generic({ ...body, status: 'resolved' }).expect(202);
  expect((await db.incident.findFirst()).status).toBe('RESOLVED');
});

test.each([
  [{ severity: 'SEV1', summary: 'x' }],
  [{ service: 'orders', severity: 'SEV1' }],
  [{ service: 'orders', severity: 'urgent', summary: 'x' }],
  [{ service: 'orders', severity: 'SEV1', summary: 'x', labels: [] }],
])('rejects the incomplete alert %j', async (body) => {
  await generic(body).expect(400);
});
