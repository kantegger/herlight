import { vi } from 'vitest';
import type { FastifyInstance } from 'fastify';

/**
 * Creates a Fastify test instance with mocked Prisma and Redis.
 *
 * Usage:
 *   const { app, prisma, redis } = await createTestApp();
 *   const response = await app.inject({ method: 'GET', url: '/health' });
 *   await app.close();
 */
export async function createTestApp(options?: { enableSOS?: boolean }) {
  // Env must be set before importing buildApp (which imports config)
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.JWT_SECRET = 'test-jwt-secret-minimum-16-chars';
  process.env.EVIDENCE_ENCRYPTION_KEY = Buffer.from('a'.repeat(32)).toString('base64');
  process.env.FEATURE_SOS = options?.enableSOS ? 'true' : 'false';
  process.env.FEATURE_MATERIAL_HELP = 'true';
  process.env.FEATURE_COMPANION = 'true';

  const { buildApp } = await import('../../app.js');

  // Mock Prisma — stub commonly used models
  const prisma = createMockPrisma();
  const redis = createMockRedis();

  const app = await buildApp({
    prisma: prisma as any,
    redis: redis as any,
    logger: false,
  });

  await app.ready();

  return { app, prisma, redis };
}

/** Sign a JWT for testing. Call after app.ready(). */
export function signToken(app: FastifyInstance, payload: { id: string; phone: string; role: string }): string {
  return app.jwt.sign(payload);
}

function createMockPrisma() {
  return {
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    helpRequest: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    timelineEvent: {
      create: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([]),
    },
    evidenceRecord: {
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'ev-mock', ...data })),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    emergencyContact: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    complaint: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    communityCode: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      update: vi.fn(),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
}

function createMockRedis() {
  const store = new Map<string, string>();
  return {
    get: vi.fn().mockImplementation((key: string) => Promise.resolve(store.get(key) || null)),
    set: vi.fn().mockImplementation((key: string, val: string) => { store.set(key, val); return Promise.resolve('OK'); }),
    setex: vi.fn().mockImplementation((key: string, _ttl: number, val: string) => { store.set(key, val); return Promise.resolve('OK'); }),
    del: vi.fn().mockResolvedValue(1),
    exists: vi.fn().mockResolvedValue(0),
    ttl: vi.fn().mockResolvedValue(-2),
    sadd: vi.fn().mockResolvedValue(1),
    scard: vi.fn().mockResolvedValue(1),
    expire: vi.fn().mockResolvedValue(1),
    rpush: vi.fn().mockResolvedValue(1),
    llen: vi.fn().mockResolvedValue(0),
    lrange: vi.fn().mockResolvedValue([]),
    // expose store for tests that need to pre-populate
    _store: store,
  };
}
