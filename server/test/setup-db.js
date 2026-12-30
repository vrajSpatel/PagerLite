import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { databaseUrl } from './env.js';

const run = promisify(exec);

export default async function setup({ maxWorkers }) {
  const ids = Array.from({ length: maxWorkers }, (_, i) => i + 1);
  await Promise.all(
    ids.map((id) =>
      run('node ../node_modules/prisma/build/index.js migrate deploy', {
        cwd: new URL('..', import.meta.url),
        env: { ...process.env, DATABASE_URL: databaseUrl(id) },
      }),
    ),
  );
}
