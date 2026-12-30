import { config } from './config.js';
import { db } from './db.js';
import { HttpError } from './errors.js';
import { fingerprint, sourceKey } from './fingerprint.js';
import { addEvent, resolveIncident } from './incidents.js';
import { startEscalation } from './escalation.js';

const SEVERITIES = { critical: 'SEV1', warning: 'SEV2', info: 'SEV3', sev1: 'SEV1', sev2: 'SEV2', sev3: 'SEV3' };

const parseSeverity = (value) => SEVERITIES[String(value).toLowerCase()];

export function fromAlertmanager(body) {
  if (!Array.isArray(body?.alerts)) throw new HttpError(400, 'alerts must be a list');

  return body.alerts.map((alert) => {
    const { alertname, service, severity } = alert.labels ?? {};
    if (!alertname) throw new HttpError(400, 'every alert needs an alertname label');
    const startsAt = new Date(alert.startsAt);
    return {
      name: alertname,
      service: service ?? 'unknown',
      // A missing label must not hide an outage, so it still pages as SEV2
      severity: parseSeverity(severity) ?? 'SEV2',
      summary: alert.annotations?.summary ?? alertname,
      labels: alert.labels,
      firing: alert.status !== 'resolved',
      startedAt: Number.isNaN(startsAt.getTime()) ? new Date() : startsAt,
    };
  });
}

export function fromGeneric(body) {
  const { service, severity, summary, labels = {}, status = 'firing' } = body ?? {};
  if (typeof service !== 'string' || !service) throw new HttpError(400, 'service is required');
  if (typeof summary !== 'string' || !summary) throw new HttpError(400, 'summary is required');
  if (!parseSeverity(severity)) throw new HttpError(400, 'severity must be SEV1, SEV2 or SEV3');
  if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
    throw new HttpError(400, 'labels must be an object');
  }
  if (!['firing', 'resolved'].includes(status)) throw new HttpError(400, 'status must be firing or resolved');

  const name = labels.alertname ?? summary;
  return {
    name,
    service,
    severity: parseSeverity(severity),
    summary,
    labels: { ...labels, alertname: name, service },
    firing: status === 'firing',
    startedAt: new Date(),
  };
}

export async function receiveAlert(alert) {
  const print = fingerprint(alert);
  return alert.firing ? receiveFiring(alert, print) : receiveResolved(alert, print);
}

const alertRow = (alert) => ({
  sourceKey: sourceKey(alert.labels),
  firing: alert.firing,
  summary: alert.summary,
  labels: alert.labels,
});

async function receiveFiring(alert, print) {
  if (config.dedup) {
    const open = await db.incident.findUnique({ where: { openKey: print } });
    if (open) return attach(open, alert);
  }

  const service = await findService(alert.service);
  let incident;
  try {
    incident = await db.incident.create({
      data: {
        title: alert.summary,
        alertName: alert.name,
        severity: alert.severity,
        fingerprint: print,
        openKey: config.dedup ? print : null,
        serviceId: service.id,
        startedAt: alert.startedAt,
        alerts: { create: alertRow(alert) },
        events: { create: { type: 'alert', message: `Alert received: ${alert.summary}` } },
      },
    });
  } catch (error) {
    // P2002: another request opened the same incident a moment ago
    if (error.code === 'P2002') return receiveFiring(alert, print);
    throw error;
  }
  await startEscalation(incident.id);
  return incident;
}

async function attach(incident, alert) {
  await db.alert.create({ data: { ...alertRow(alert), incidentId: incident.id } });

  // SEV1 < SEV2 < SEV3 as text, so "smaller" is worse
  if (alert.severity < incident.severity) {
    await addEvent(incident.id, 'severity', `Severity raised from ${incident.severity} to ${alert.severity}`);
    return db.incident.update({
      where: { id: incident.id },
      data: { severity: alert.severity, title: alert.summary },
    });
  }
  return incident;
}

async function receiveResolved(alert, print) {
  const open = await db.incident.findMany({
    where: { fingerprint: print, status: { not: 'RESOLVED' } },
    include: { alerts: { orderBy: { id: 'asc' } } },
  });
  const row = alertRow(alert);

  for (const incident of open) {
    // One incident can hold several alert series. It ends when the last one clears.
    const firing = new Map(incident.alerts.map((a) => [a.sourceKey, a.firing]));
    if (!firing.has(row.sourceKey)) continue;
    firing.set(row.sourceKey, false);

    await db.alert.create({ data: { ...row, incidentId: incident.id } });
    if (![...firing.values()].includes(true)) await resolveIncident(incident.id);
  }
  return null;
}

async function findService(name) {
  const service = await db.service.findUnique({ where: { name } });
  if (service) return service;
  // An alert from a service nobody registered goes to the first team instead of being dropped
  const team = await db.team.findFirstOrThrow({ orderBy: { id: 'asc' } });
  return db.service.upsert({ where: { name }, update: {}, create: { name, teamId: team.id } });
}
