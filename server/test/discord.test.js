import { jest } from '@jest/globals';
import { db } from '../src/db.js';
import { buildPage, handleButton } from '../src/discord.js';
import { runbookRuns } from '../src/queues.js';
import { alert, close, reset, sendAlerts } from './helpers.js';

let maya;
let liam;
let incident;

beforeEach(async () => {
  [maya, liam] = (await reset()).members;
  await sendAlerts([alert()]);
  incident = await db.incident.findFirst({ include: { service: true } });
});
afterAll(close);

async function click(customId, discordId = maya.discordId) {
  const interaction = {
    isButton: () => true,
    customId,
    user: { id: discordId },
    deferReply: jest.fn(),
    editReply: jest.fn(),
  };
  await handleButton(interaction);
  return interaction.editReply.mock.calls[0][0];
}

test('a page mentions the person and has a button per action', async () => {
  const page = await buildPage(incident, maya);
  const buttons = page.components.flatMap((row) => row.toJSON().components.map((b) => b.custom_id));

  expect(page.content).toContain(`<@${maya.discordId}>`);
  expect(buttons).toEqual([
    `ack:${incident.id}`,
    `resolve:${incident.id}`,
    `run:${incident.id}:orders-logs`,
    `run:${incident.id}:restart-orders`,
  ]);
});

test('falls back to a name, and to @here for the team channel', async () => {
  expect((await buildPage(incident, liam)).content).toContain('**Liam**');
  expect((await buildPage(incident, undefined)).content).toContain('@here');
});

test('the buttons acknowledge, run a step and resolve', async () => {
  expect(await click(`ack:${incident.id}`)).toContain('is yours');
  expect(await click(`ack:${incident.id}`)).toBe('Incident is already acknowledged');

  await click(`run:${incident.id}:restart-orders`);
  expect((await runbookRuns.getWaiting())[0].data).toMatchObject({ action: 'restart-orders', userName: 'Maya' });

  await click(`resolve:${incident.id}`);
  expect((await db.incident.findFirst()).status).toBe('RESOLVED');
});

test('someone who is not linked cannot do anything', async () => {
  expect(await click(`ack:${incident.id}`, '999')).toContain('not linked');
  expect((await db.incident.findFirst()).status).toBe('TRIGGERED');
});
