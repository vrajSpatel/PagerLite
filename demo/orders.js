import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import express from 'express';
import client from 'prom-client';

const PAYMENTS_URL = process.env.PAYMENTS_URL ?? 'http://localhost:4102';
const LOG_DIR = process.env.LOG_DIR ?? './order-logs';
const MB = 1024 * 1024;
const DISK_SIZE = 50 * MB; // pretend the volume is this big

await mkdir(LOG_DIR, { recursive: true });

async function diskUsed() {
  const files = await readdir(LOG_DIR);
  const sizes = await Promise.all(files.map(async (file) => (await stat(`${LOG_DIR}/${file}`)).size));
  return sizes.reduce((sum, size) => sum + size, 0) / DISK_SIZE;
}

new client.Gauge({
  name: 'disk_used_ratio',
  help: 'Share of the log volume in use',
  labelNames: ['volume'],
  async collect() {
    this.set({ volume: 'order-logs' }, await diskUsed());
  },
});

const app = express();

app.get('/health', (req, res) => res.json({ ok: true }));
app.get('/metrics', async (req, res) => res.type(client.register.contentType).send(await client.register.metrics()));

app.post('/chaos/crash', (req, res) => {
  res.on('finish', () => {
    console.error('Out of memory, shutting down');
    process.exit(1);
  });
  res.send('orders is going down');
});

app.post('/chaos/fill-disk', async (req, res) => {
  for (let i = 1; i <= 9; i++) await writeFile(`${LOG_DIR}/orders-${i}.log`, Buffer.alloc(5 * MB));
  console.warn('Log volume is at 90%');
  res.send('disk is at 90%');
});

app.post('/admin/delete-old-logs', async (req, res) => {
  const files = await readdir(LOG_DIR);
  await Promise.all(files.map((file) => rm(`${LOG_DIR}/${file}`)));
  res.send(`Deleted ${files.length} old log files`);
});

app.listen(4101, () => console.log('orders is on port 4101'));

// Customers paying for their orders
const METHODS = ['card', 'paypal', 'gift-card'];
setInterval(() => {
  for (const method of METHODS) {
    fetch(`${PAYMENTS_URL}/charge?method=${method}`, { method: 'POST' }).catch((error) =>
      console.error(`Payment by ${method} failed:`, error.message),
    );
  }
}, 500);
