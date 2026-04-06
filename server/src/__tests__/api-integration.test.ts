import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';

// Env must be set before any import
beforeAll(() => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.JWT_SECRET = 'test-jwt-secret-minimum-16-chars';
  process.env.EVIDENCE_ENCRYPTION_KEY = Buffer.from('a'.repeat(32)).toString('base64');
  process.env.FEATURE_SOS = 'true';
  process.env.FEATURE_MATERIAL_HELP = 'true';
  process.env.FEATURE_COMPANION = 'true';
});

/**
 * API-level integration tests using app.inject().
 * Verifies HTTP status codes, auth enforcement, and response shapes at the transport layer.
 */
describe('API Integration', () => {
  let app: FastifyInstance;
  let prisma: any;
  let redis: any;

  beforeAll(async () => {
    const helper = await import('./helpers/test-app.js');
    const result = await helper.createTestApp({ enableSOS: true });
    app = result.app;
    prisma = result.prisma;
    redis = result.redis;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    // Reset all mock call counts and queued return values between tests
    vi.clearAllMocks();
  });

  function signToken(payload: { id: string; phone: string; role: string }) {
    return app.jwt.sign(payload);
  }

  // ── Health ────────────────────────────────────────────────────────────────

  describe('GET /health', () => {
    it('returns 200 with feature flags', async () => {
      const res = await app.inject({ method: 'GET', url: '/health' });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.status).toBe('ok');
      expect(body.features).toHaveProperty('sos');
    });
  });

  // ── Unauthenticated access ────────────────────────────────────────────────

  describe('Unauthenticated access', () => {
    it('rejects SOS trigger without token', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/help/sos/trigger',
        payload: { latitude: 39.9, longitude: 116.3 },
      });
      expect(res.statusCode).toBe(401);
    });

    it('rejects admin stats without token', async () => {
      const res = await app.inject({ method: 'GET', url: '/admin/stats' });
      expect(res.statusCode).toBe(401);
    });

    it('allows admin login without token (unauthenticated endpoint)', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);

      const res = await app.inject({
        method: 'POST',
        url: '/admin/login',
        payload: { phone: '13800000000', password: 'wrong' },
      });

      // 401 from "Invalid credentials", NOT from auth middleware
      expect(res.statusCode).toBe(401);
      expect(res.json().error).toBe('Invalid credentials');
    });
  });

  // ── Ban enforcement ───────────────────────────────────────────────────────

  describe('Banned user enforcement', () => {
    it('returns 403 for banned user on authenticated route', async () => {
      const token = signToken({ id: 'banned-user', phone: '13800000099', role: 'USER' });

      // Auth middleware queries ban status
      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: new Date('2026-01-01') });

      const res = await app.inject({
        method: 'POST',
        url: '/user/location',
        headers: { authorization: `Bearer ${token}` },
        payload: { latitude: 39.9, longitude: 116.3 },
      });

      expect(res.statusCode).toBe(403);
      expect(res.json().error).toBe('Account has been suspended');
    });

    it('allows non-banned user through', async () => {
      const token = signToken({ id: 'good-user', phone: '13800000001', role: 'USER' });

      // Auth middleware: not banned
      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: null });
      // Route handler: update location
      prisma.user.update.mockResolvedValueOnce({
        id: 'good-user', lastLatitude: 39.9, lastLongitude: 116.3,
      });

      const res = await app.inject({
        method: 'POST',
        url: '/user/location',
        headers: { authorization: `Bearer ${token}` },
        payload: { latitude: 39.9, longitude: 116.3 },
      });

      expect(res.statusCode).toBe(200);
    });
  });

  // ── SOS detail authorization ──────────────────────────────────────────────

  describe('SOS detail — object-level authorization', () => {
    it('returns 403 when non-owner non-admin views SOS', async () => {
      const token = signToken({ id: 'random-user', phone: '13800000003', role: 'USER' });

      // Auth middleware: not banned
      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: null });
      // Route: SOS owned by someone else
      prisma.helpRequest.findUnique.mockResolvedValueOnce({
        id: 'sos-123',
        requesterId: 'victim-user',
        type: 'SOS',
        requester: { id: 'victim-user', nickname: 'Victim' },
        timelineEvents: [],
      });

      const res = await app.inject({
        method: 'GET',
        url: '/help/sos/sos-123',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(403);
      expect(res.json().error).toBe('Not authorized to view this SOS request');
    });

    it('allows owner to view their SOS request', async () => {
      const token = signToken({ id: 'victim-user', phone: '13800000004', role: 'USER' });

      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: null });
      prisma.helpRequest.findUnique.mockResolvedValueOnce({
        id: 'sos-123',
        requesterId: 'victim-user',
        type: 'SOS',
        requester: { id: 'victim-user', nickname: 'Victim' },
        timelineEvents: [],
      });

      const res = await app.inject({
        method: 'GET',
        url: '/help/sos/sos-123',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().success).toBe(true);
    });

    it('allows admin to view any SOS request', async () => {
      const token = signToken({ id: 'admin-user', phone: '13800000000', role: 'ADMIN' });

      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: null });
      prisma.helpRequest.findUnique.mockResolvedValueOnce({
        id: 'sos-123',
        requesterId: 'victim-user',
        type: 'SOS',
        requester: { id: 'victim-user', nickname: 'Victim' },
        timelineEvents: [],
      });

      const res = await app.inject({
        method: 'GET',
        url: '/help/sos/sos-123',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
    });
  });

  // ── SOS location injection ────────────────────────────────────────────────

  describe('SOS location update — requester-only', () => {
    it('rejects location from non-requester with 403', async () => {
      const token = signToken({ id: 'attacker', phone: '13800000005', role: 'USER' });

      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: null });
      // Redis: SOS active, owned by victim-user (not attacker)
      redis.get.mockResolvedValueOnce('victim-user');

      const res = await app.inject({
        method: 'POST',
        url: '/help/sos/sos-123/location',
        headers: { authorization: `Bearer ${token}` },
        payload: { latitude: 0, longitude: 0 },
      });

      expect(res.statusCode).toBe(403);
      expect(res.json().error).toContain('Only the SOS requester');
    });

    it('allows location update from the requester', async () => {
      const token = signToken({ id: 'victim-user', phone: '13800000004', role: 'USER' });

      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: null });
      redis.get.mockResolvedValueOnce('victim-user');

      const res = await app.inject({
        method: 'POST',
        url: '/help/sos/sos-123/location',
        headers: { authorization: `Bearer ${token}` },
        payload: { latitude: 39.9987, longitude: 116.3267 },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().success).toBe(true);
    });
  });

  // ── Admin role enforcement ────────────────────────────────────────────────

  describe('Admin role enforcement', () => {
    it('rejects non-admin from admin routes', async () => {
      const token = signToken({ id: 'regular-user', phone: '13800000006', role: 'USER' });

      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: null });

      const res = await app.inject({
        method: 'GET',
        url: '/admin/stats',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(403);
      expect(res.json().error).toBe('Admin access required');
    });

    it('allows ADMIN to access admin routes', async () => {
      const token = signToken({ id: 'admin-user', phone: '13800000000', role: 'ADMIN' });

      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: null });

      const res = await app.inject({
        method: 'GET',
        url: '/admin/stats',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
    });

    it('allows AUDITOR to access admin routes', async () => {
      const token = signToken({ id: 'auditor-user', phone: '13800000007', role: 'AUDITOR' });

      prisma.user.findUnique.mockResolvedValueOnce({ bannedAt: null });

      const res = await app.inject({
        method: 'GET',
        url: '/admin/stats',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
    });
  });
});
