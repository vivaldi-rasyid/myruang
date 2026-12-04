import 'dotenv/config';
import { buildApp } from './app.js';
import { config } from './config.js';
import { runJobs } from './lib/scheduler.js';

const app = await buildApp();

const timer = setInterval(() => { runJobs(app.prisma, app.realtime, app.log).catch((err) => app.log.error({ err }, 'runJobs gagal')); }, 60_000);
timer.unref();
app.addHook('onClose', async () => clearInterval(timer));

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    app.log.info({ sig }, 'shutting down');
    app.close().then(() => process.exit(0), () => process.exit(1));
  });
}

try {
  await app.listen({ port: config.PORT, host: '0.0.0.0' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
