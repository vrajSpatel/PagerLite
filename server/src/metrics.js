import { db } from './db.js';

export const getSummary = async () => ({
  rawAlerts: await db.alert.count({ where: { firing: true } }),
  incidents: await db.incident.count(),
});

// Average seconds to acknowledge and to resolve, per service and week (weeks start on Monday)
export const getWeeklyMetrics = () => db.$queryRaw`
  SELECT s.name AS service,
         date_trunc('week', i."createdAt") AS week,
         count(*)::int AS incidents,
         avg(extract(epoch FROM i."acknowledgedAt" - i."createdAt"))::float AS mtta,
         avg(extract(epoch FROM i."resolvedAt" - i."createdAt"))::float AS mttr
  FROM "Incident" i
  JOIN "Service" s ON s.id = i."serviceId"
  GROUP BY s.name, week
  ORDER BY week DESC, s.name`;
