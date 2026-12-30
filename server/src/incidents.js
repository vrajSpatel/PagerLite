import { db } from './db.js';
import { HttpError } from './errors.js';
import { writePostmortem } from './postmortem.js';

export const addEvent = (incidentId, type, message, extra = {}) =>
  db.event.create({ data: { incidentId, type, message, ...extra } });

export async function getIncident(id) {
  const incident = await db.incident.findUnique({
    where: { id },
    include: {
      service: { include: { team: true } },
      owner: true,
      events: { orderBy: { id: 'asc' }, include: { user: true } },
      _count: { select: { alerts: { where: { firing: true } } } },
    },
  });
  if (!incident) throw new HttpError(404, 'Incident not found');
  return incident;
}

export async function getUser(id) {
  const user = Number.isInteger(id) && (await db.user.findUnique({ where: { id } }));
  if (!user) throw new HttpError(400, 'userId must be an existing user');
  return user;
}

export async function acknowledgeIncident(id, user) {
  // The status is part of the update, so two people clicking at once can't both win
  const { count } = await db.incident.updateMany({
    where: { id, status: 'TRIGGERED' },
    data: { status: 'ACKNOWLEDGED', acknowledgedAt: new Date(), ownerId: user.id },
  });
  if (count === 0) {
    const incident = await getIncident(id);
    throw new HttpError(409, `Incident is already ${incident.status.toLowerCase()}`);
  }
  await addEvent(id, 'acknowledged', `Acknowledged by ${user.name}`, { userId: user.id });
}

export async function resolveIncident(id, user) {
  const { count } = await db.incident.updateMany({
    where: { id, status: { not: 'RESOLVED' } },
    data: { status: 'RESOLVED', resolvedAt: new Date(), openKey: null },
  });
  if (count === 0) {
    await getIncident(id);
    throw new HttpError(409, 'Incident is already resolved');
  }
  await addEvent(id, 'resolved', user ? `Resolved by ${user.name}` : 'Resolved, all alerts cleared', {
    userId: user?.id,
  });
  await db.incident.update({
    where: { id },
    data: { postmortem: writePostmortem(await getIncident(id)) },
  });
}
