import { db } from '../src/db.js';
import { alert, api, close, eventsOf, reset, sendAlerts } from './helpers.js';

let maya;
let liam;
let id;

beforeEach(async () => {
  [maya, liam] = (await reset()).members;
  await sendAlerts([alert()]);
  id = (await db.incident.findFirst()).id;
});
afterAll(close);

test('acknowledge sets the owner, and only the first click counts', async () => {
  const [first, second] = await Promise.all(
    [maya, maya].map((user) => api.post(`/api/incidents/${id}/acknowledge`).send({ userId: user.id })),
  );

  expect([first.status, second.status].sort()).toEqual([204, 409]);
  const incident = await db.incident.findUnique({ where: { id } });
  expect(incident).toMatchObject({ status: 'ACKNOWLEDGED', ownerId: maya.id });
  expect(await eventsOf(id, 'acknowledged')).toEqual(['Acknowledged by Maya']);
});

test('resolving writes a postmortem with the whole timeline', async () => {
  await api.post(`/api/incidents/${id}/acknowledge`).send({ userId: maya.id });
  await api.post(`/api/incidents/${id}/notes`).send({ userId: liam.id, text: 'It ran out of memory' }).expect(204);
  await api.post(`/api/incidents/${id}/resolve`).send({ userId: maya.id }).expect(204);

  const { body } = await api.get(`/api/incidents/${id}`);
  expect(body.status).toBe('RESOLVED');
  for (const text of ['handled by Maya', 'Liam: It ran out of memory', 'Resolved by Maya', 'Time to resolve', '- [ ]']) {
    expect(body.postmortem).toContain(text);
  }
  await api.post(`/api/incidents/${id}/resolve`).send({ userId: maya.id }).expect(409);
});

test('answers 400 for an unknown user and 404 for an unknown incident', async () => {
  await api.post(`/api/incidents/${id}/acknowledge`).send({ userId: 999 }).expect(400);
  await api.post('/api/incidents/999/acknowledge').send({ userId: maya.id }).expect(404);
  await api.get('/api/incidents/abc').expect(400);
});

test('reports MTTA and MTTR per service and week', async () => {
  const createdAt = new Date('2026-03-04T10:00:00Z');
  const after = (seconds) => new Date(createdAt.getTime() + seconds * 1000);
  await db.incident.update({
    where: { id },
    data: { createdAt, acknowledgedAt: after(60), resolvedAt: after(300), status: 'RESOLVED' },
  });

  const { body } = await api.get('/api/metrics');
  expect(body).toEqual([
    { service: 'orders', week: '2026-03-02T00:00:00.000Z', incidents: 1, mtta: 60, mttr: 300 },
  ]);
});
