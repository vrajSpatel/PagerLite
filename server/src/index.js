import { app } from './app.js';
import { config } from './config.js';
import { startDiscord } from './discord.js';
import { pageForgottenIncidents, startEscalationWorker } from './escalation.js';
import { startRunbookWorker } from './runbooks.js';

await startDiscord();
const workers = [startEscalationWorker(), startRunbookWorker()];
await pageForgottenIncidents();

const server = app.listen(config.port, () => console.log(`PagerLite is on port ${config.port}`));

// Finish the running jobs before Docker stops the container
process.on('SIGTERM', async () => {
  server.close();
  await Promise.all(workers.map((worker) => worker.close()));
  process.exit(0);
});
