import { Queue } from 'bullmq';
import { config } from './config.js';

const { hostname, port, pathname } = new URL(config.redisUrl);

export const connection = {
  host: hostname,
  port: Number(port || 6379),
  db: Number(pathname.slice(1) || 0),
  maxRetriesPerRequest: null,
};

const defaultJobOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: true,
  removeOnFail: 100,
};

export const escalations = new Queue('escalations', { connection, defaultJobOptions });
// A runbook step is never retried by itself, a person decides whether to run it again
export const runbookRuns = new Queue('runbooks', {
  connection,
  defaultJobOptions: { ...defaultJobOptions, attempts: 1 },
});
