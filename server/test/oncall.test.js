import { whoIsOnCall } from '../src/oncall.js';
import { api, close, reset } from './helpers.js';

afterAll(close);

const rotationStart = new Date('2026-01-05T13:00:00Z');
const [a, b, c] = ['A', 'B', 'C'].map((name, position) => ({ id: position + 1, name, position }));
const names = (team, at) => {
  const { primary, secondary } = whoIsOnCall({ rotationStart, overrides: [], ...team }, new Date(at));
  return [primary?.name, secondary?.name];
};

test.each([
  ['2026-01-05T13:00:00Z', ['A', 'B']],
  ['2026-01-12T12:59:59Z', ['A', 'B']],
  ['2026-01-12T13:00:00Z', ['B', 'C']],
  ['2026-01-19T13:00:00Z', ['C', 'A']],
  ['2026-01-26T13:00:00Z', ['A', 'B']],
  ['2026-01-01T00:00:00Z', ['C', 'A']],
])('rotation at %s', (at, expected) => {
  expect(names({ members: [c, a, b] }, at)).toEqual(expected);
});

test('an override replaces the primary, only for its hours', () => {
  const swap = (userId) => ({
    members: [a, b, c],
    overrides: [
      { id: 1, userId, startsAt: new Date('2026-01-06T00:00:00Z'), endsAt: new Date('2026-01-07T00:00:00Z') },
    ],
  });

  expect(names(swap(3), '2026-01-06T12:00:00Z')).toEqual(['C', 'B']);
  expect(names(swap(2), '2026-01-06T12:00:00Z')).toEqual(['B', 'A']);
  expect(names(swap(3), '2026-01-07T00:00:00Z')).toEqual(['A', 'B']);
});

test('works with one member or none', () => {
  expect(names({ members: [a] }, '2026-01-06T00:00:00Z')).toEqual(['A', undefined]);
  expect(names({ members: [] }, '2026-01-06T00:00:00Z')).toEqual([undefined, undefined]);
});

test('a swap made through the API shows up in who is on call', async () => {
  const team = await reset();
  const liam = team.members[1];
  const hour = 3_600_000;
  const swap = { userId: liam.id, startsAt: new Date(Date.now() - hour), endsAt: new Date(Date.now() + hour) };

  const { body: override } = await api.post(`/api/teams/${team.id}/overrides`).send(swap).expect(201);
  let { body } = await api.get('/api/on-call');
  expect(body[0]).toMatchObject({ team: 'Storefront', primary: { name: 'Liam' }, secondary: { name: 'Maya' } });

  await api.delete(`/api/overrides/${override.id}`).expect(204);
  ({ body } = await api.get('/api/on-call'));
  expect(body[0].primary.name).toBe('Maya');
});

test('rejects a swap that ends before it starts', async () => {
  const team = await reset();
  await api
    .post(`/api/teams/${team.id}/overrides`)
    .send({ userId: team.members[0].id, startsAt: '2026-01-02', endsAt: '2026-01-01' })
    .expect(400);
});
