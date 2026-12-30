import { setTimeout as sleep } from 'node:timers/promises';
import express from 'express';
import client from 'prom-client';

const latency = new client.Histogram({
  name: 'payment_duration_seconds',
  help: 'Time to charge a customer',
  labelNames: ['method'],
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5],
});

// Every charge looks through the cache, so a cache that never gets cleaned makes payments slow
let cacheEntries = 500;

const app = express();

app.get('/health', (req, res) => res.json({ ok: true }));
app.get('/metrics', async (req, res) => res.type(client.register.contentType).send(await client.register.metrics()));

app.post('/charge', async (req, res) => {
  const stop = latency.startTimer({ method: req.query.method });
  await sleep(30 + cacheEntries / 100);
  stop();
  res.json({ ok: true });
});

app.post('/chaos/grow-cache', (req, res) => {
  cacheEntries = 150_000;
  console.warn(`Cache has ${cacheEntries} entries, charges are slow`);
  res.send('payments is slow');
});

app.post('/admin/clear-cache', (req, res) => {
  const removed = cacheEntries;
  cacheEntries = 0;
  res.send(`Removed ${removed} cache entries`);
});

app.listen(4102, () => console.log('payments is on port 4102'));
