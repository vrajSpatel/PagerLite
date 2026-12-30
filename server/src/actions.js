import http from 'node:http';

const ORDERS_URL = process.env.ORDERS_URL ?? 'http://localhost:4101';
const PAYMENTS_URL = process.env.PAYMENTS_URL ?? 'http://localhost:4102';

function docker(method, path) {
  return new Promise((resolve, reject) => {
    const request = http.request({ socketPath: '/var/run/docker.sock', method, path }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => {
        const body = Buffer.concat(chunks);
        if (response.statusCode >= 400) reject(new Error(`Docker answered ${response.statusCode}: ${body}`));
        else resolve(body);
      });
    });
    request.on('error', reject);
    request.end();
  });
}

async function restart(container) {
  await docker('POST', `/containers/${container}/restart?t=5`);
  return `${container} restarted`;
}

async function lastLogs(container) {
  let body = await docker('GET', `/containers/${container}/logs?stdout=1&stderr=1&tail=100`);
  // Docker puts an 8 byte header before each piece of output, the last 4 bytes are its length
  let text = '';
  while (body.length >= 8) {
    const end = 8 + body.readUInt32BE(4);
    text += body.subarray(8, end);
    body = body.subarray(end);
  }
  return text || 'No log lines';
}

async function post(url) {
  const response = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(10_000) });
  const text = await response.text();
  if (!response.ok) throw new Error(`${url} answered ${response.status}: ${text}`);
  return text;
}

// The allow-list. A runbook can only name these keys, and nothing takes input from the user.
export const actions = {
  'restart-orders': () => restart('pagerlite-orders'),
  'orders-logs': () => lastLogs('pagerlite-orders'),
  'delete-old-order-logs': () => post(`${ORDERS_URL}/admin/delete-old-logs`),
  'payments-logs': () => lastLogs('pagerlite-payments'),
  'clear-payments-cache': () => post(`${PAYMENTS_URL}/admin/clear-cache`),
};
