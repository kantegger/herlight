import { PrismaClient } from '@prisma/client';
import { Redis } from 'ioredis';
import { env, features } from './config/index.js';
import { buildApp } from './app.js';
import { setupSocketIO } from './realtime/index.js';
import { startRetentionScheduler } from './modules/evidence/retention.js';

async function main() {
  // ── Dependencies ──────────────────────────────────────────────────────────
  const prisma = new PrismaClient();
  await prisma.$connect();

  const redis = new Redis(env.REDIS_URL);

  // ── Build app ─────────────────────────────────────────────────────────────
  const app = await buildApp({ prisma, redis });

  // ── Start ─────────────────────────────────────────────────────────────────
  const address = await app.listen({ port: env.PORT, host: env.HOST });

  // Setup Socket.IO on the same HTTP server
  const io = setupSocketIO(app.server, app);
  app.decorate('io', io);

  // Start evidence retention cleanup scheduler
  const retentionTimer = startRetentionScheduler(prisma);
  app.log.info('Evidence retention scheduler started');

  app.log.info(`🔦 HerLight server running at ${address}`);
  app.log.info(`   Features: material=${features.materialHelp} companion=${features.companion} sos=${features.sos}`);

  // ── Graceful shutdown ─────────────────────────────────────────────────────
  const shutdown = async () => {
    app.log.info('Shutting down...');
    clearInterval(retentionTimer);
    io.close();
    await redis.quit();
    await prisma.$disconnect();
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
