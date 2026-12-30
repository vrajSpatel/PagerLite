import request from 'supertest';
import { app } from '../src/app.js';
import { db } from '../src/db.js';
import { escalations, runbookRuns } from '../src/queues.js';

export const api = request(app);

export async function reset() {
  await escalations.obliterate({ force: true });
  await runbookRuns.obliterate({ force: true });
  await db.$executeRaw`TRUNCATE "Event", "Alert", "Incident", "Override", "User", "Service", "Team" RESTART IDENTITY CASCADE`;
  return db.team.create({
    data: {
      name: 'Storefront',
      // The rotation starts now, so Maya is primary and Liam is secondary
      rotationStart: new Date(),
      services: { create: { name: 'orders' } },
      members: {
        create: [
          { name: 'Maya', position: 0, discordId: '100000000000000001' },
          { name: 'Liam', position: 1 },
        ],
      },
    },
    include: { members: { orderBy: { position: 'asc' } } },
  });
}

export async function close() {
  await escalations.close();
  await runbookRuns.close();
  await db.$disconnect();
}

export const sendAlerts = (alerts, secret = 'test-secret') =>
  api.post('/alerts/alertmanager').set('Authorization', `Bearer ${secret}`).send({ alerts });

export const alert = ({ status = 'firing', summary = 'Orders API is down', ...labels } = {}) => ({
  status,
  labels: { alertname: 'OrdersDown', service: 'orders', severity: 'critical', instance: 'orders:4101', ...labels },
  annotations: { summary },
  startsAt: new Date(Date.now() - 5000).toISOString(),
});

export async function waitFor(check, timeout = 5000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Waited too long');
}

export const eventsOf = async (incidentId, type) =>
  (await db.event.findMany({ where: { incidentId, type }, orderBy: { id: 'asc' } })).map((e) => e.message);
