import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { env, features } from './config/index.js';
import { authenticate } from './middleware/auth.js';
import { authRoutes } from './modules/auth/routes.js';
import { userRoutes } from './modules/user/routes.js';
import { materialHelpRoutes } from './modules/help-request/material/routes.js';
import { companionRoutes } from './modules/help-request/companion/routes.js';
import { sosRoutes } from './modules/help-request/sos/routes.js';
import { adminRoutes } from './modules/admin/routes.js';
import { evidenceRoutes } from './modules/evidence/routes.js';
import './types.js';

export interface BuildAppOptions {
  prisma: PrismaClient;
  redis: Redis;
  logger?: boolean;
}

/**
 * Build a fully configured Fastify app WITHOUT calling listen().
 *
 * This factory is used by:
 * - index.ts (production: real Prisma + Redis, then listen + Socket.IO + scheduler)
 * - Integration tests (mock Prisma + Redis, then app.inject())
 */
export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? (env.NODE_ENV === 'development'
      ? { level: env.LOG_LEVEL, transport: { target: 'pino-pretty', options: { colorize: true } } }
      : { level: env.LOG_LEVEL }),
  });

  // ── Plugins ───────────────────────────────────────────────────────────────
  await app.register(cors, { origin: true });
  await app.register(jwt, { secret: env.JWT_SECRET, sign: { expiresIn: env.JWT_EXPIRES_IN } });

  // ── Dependencies ──────────────────────────────────────────────────────────
  app.decorate('prisma', options.prisma);
  app.decorate('redis', options.redis);
  app.decorate('authenticate', authenticate);

  // ── Routes ────────────────────────────────────────────────────────────────
  await app.register(authRoutes);
  await app.register(userRoutes);

  if (features.materialHelp) {
    await app.register(materialHelpRoutes);
  }

  if (features.companion) {
    await app.register(companionRoutes);
  }

  if (features.sos) {
    await app.register(sosRoutes);
  }

  await app.register(adminRoutes);
  await app.register(evidenceRoutes);

  // ── Health check ────────────────────────────────────────────────────────
  app.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    features: {
      materialHelp: features.materialHelp,
      companion: features.companion,
      sos: features.sos,
    },
  }));

  app.get('/api/features', async () => ({ features }));

  // ── Error handler ───────────────────────────────────────────────────────
  app.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
    app.log.error(error);

    if (error.name === 'ZodError') {
      return reply.status(400).send({
        success: false,
        error: 'Validation error',
        details: JSON.parse(error.message),
      });
    }

    const statusCode = error.statusCode ?? 500;
    return reply.status(statusCode).send({
      success: false,
      error: error.message || 'Internal server error',
    });
  });

  return app;
}
