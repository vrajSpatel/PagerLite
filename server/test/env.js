// Every Jest worker gets its own Postgres and Redis database, so test files can run side by side
const worker = Number(process.env.JEST_WORKER_ID ?? 1);

export const databaseUrl = (id) => `postgresql://pagerlite:pagerlite@localhost:5433/pagerlite_test_${id}`;

process.env.WEBHOOK_SECRET = 'test-secret';
process.env.DATABASE_URL = databaseUrl(worker);
process.env.REDIS_URL = `redis://localhost:6380/${worker}`;
process.env.ORDERS_URL = 'http://localhost:4199';
