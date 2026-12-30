import { createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { fromAlertmanager, fromGeneric, receiveAlert } from './alerts.js';
import { config } from './config.js';
import { db } from './db.js';
import { HttpError } from './errors.js';
import { acknowledgeIncident, addEvent, getIncident, getUser, resolveIncident } from './incidents.js';
import { getSummary, getWeeklyMetrics } from './metrics.js';
import { getTeams, whoIsOnCall } from './oncall.js';
import { getRunbook, queueStep } from './runbooks.js';

const DASHBOARD = fileURLToPath(new URL('../../dashboard/dist', import.meta.url));

export const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => res.json({ ok: true }));

const sha256 = (value) => createHash('sha256').update(value).digest();

function checkSecret(req, res, next) {
  const sent = sha256(req.get('authorization') ?? '');
  if (!timingSafeEqual(sent, sha256(`Bearer ${config.webhookSecret}`))) throw new HttpError(401, 'Wrong secret');
  next();
}

app.post('/alerts/alertmanager', checkSecret, async (req, res) => {
  const alerts = fromAlertmanager(req.body);
  for (const alert of alerts) await receiveAlert(alert);
  res.status(202).json({ received: alerts.length });
});

app.post('/alerts/generic', checkSecret, async (req, res) => {
  const incident = await receiveAlert(fromGeneric(req.body));
  res.status(202).json({ incidentId: incident?.id ?? null });
});

const api = express.Router();
app.use('/api', api);

api.param('id', (req, res, next, value) => {
  req.id = Number(value);
  if (!Number.isInteger(req.id)) throw new HttpError(400, 'id must be a number');
  next();
});

api.get('/summary', async (req, res) => res.json(await getSummary()));
api.get('/metrics', async (req, res) => res.json(await getWeeklyMetrics()));

api.get('/incidents', async (req, res) => {
  const include = {
    service: true,
    owner: true,
    _count: { select: { alerts: { where: { firing: true } } } },
  };
  const [open, resolved] = await Promise.all([
    db.incident.findMany({
      where: { status: { not: 'RESOLVED' } },
      orderBy: [{ severity: 'asc' }, { id: 'desc' }],
      include,
    }),
    db.incident.findMany({ where: { status: 'RESOLVED' }, orderBy: { resolvedAt: 'desc' }, take: 20, include }),
  ]);
  res.json({ open, resolved });
});

api.get('/incidents/:id', async (req, res) => {
  const incident = await getIncident(req.id);
  res.json({ ...incident, runbook: await getRunbook(incident.alertName) });
});

api.post('/incidents/:id/acknowledge', async (req, res) => {
  await acknowledgeIncident(req.id, await getUser(req.body?.userId));
  res.sendStatus(204);
});

api.post('/incidents/:id/resolve', async (req, res) => {
  await resolveIncident(req.id, await getUser(req.body?.userId));
  res.sendStatus(204);
});

api.post('/incidents/:id/notes', async (req, res) => {
  const user = await getUser(req.body?.userId);
  const text = String(req.body.text ?? '').trim();
  if (!text) throw new HttpError(400, 'text is required');
  const incident = await getIncident(req.id);
  await addEvent(incident.id, 'note', `${user.name}: ${text}`, { userId: user.id });
  res.sendStatus(204);
});

api.post('/incidents/:id/runbook', async (req, res) => {
  await queueStep(req.id, req.body?.action, await getUser(req.body?.userId));
  res.sendStatus(202);
});

api.get('/teams', async (req, res) => {
  const teams = await getTeams();
  res.json(teams.map((team) => ({ ...team, onCall: whoIsOnCall(team) })));
});

api.get('/on-call', async (req, res) => {
  const teams = await getTeams();
  res.json(teams.map((team) => ({ team: team.name, ...whoIsOnCall(team) })));
});

api.patch('/teams/:id', async (req, res) => {
  const { escalateAfterSec } = req.body ?? {};
  if (!Number.isInteger(escalateAfterSec) || escalateAfterSec < 10 || escalateAfterSec > 86_400) {
    throw new HttpError(400, 'escalateAfterSec must be between 10 and 86400');
  }
  await db.team.update({ where: { id: req.id }, data: { escalateAfterSec } });
  res.sendStatus(204);
});

api.post('/teams/:id/overrides', async (req, res) => {
  const user = await getUser(req.body?.userId);
  if (user.teamId !== req.id) throw new HttpError(400, 'That person is not on this team');
  const startsAt = new Date(req.body.startsAt);
  const endsAt = new Date(req.body.endsAt);
  if (!(startsAt < endsAt)) throw new HttpError(400, 'startsAt must be before endsAt');
  res.status(201).json(await db.override.create({ data: { teamId: req.id, userId: user.id, startsAt, endsAt } }));
});

api.delete('/overrides/:id', async (req, res) => {
  await db.override.delete({ where: { id: req.id } });
  res.sendStatus(204);
});

api.patch('/users/:id', async (req, res) => {
  const discordId = req.body?.discordId || null;
  if (discordId && !/^\d{17,20}$/.test(discordId)) throw new HttpError(400, 'A Discord ID is 17 to 20 digits');
  await db.user.update({ where: { id: req.id }, data: { discordId } });
  res.sendStatus(204);
});

api.use(() => {
  throw new HttpError(404, 'Not found');
});

app.use(express.static(DASHBOARD));
app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: DASHBOARD }));

// eslint-disable-next-line no-unused-vars -- Express needs all four arguments
app.use((error, req, res, next) => {
  if (error.code === 'P2025') error = new HttpError(404, 'Not found');
  if (error.code === 'P2002') error = new HttpError(409, 'Already in use');
  const status = error.status ?? 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : error.message });
});
