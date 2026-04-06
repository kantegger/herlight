import { describe, it, expect, beforeAll, vi } from 'vitest';

// Set required env vars before importing
beforeAll(() => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.JWT_SECRET = 'test-jwt-secret-minimum-16-chars';
  process.env.EVIDENCE_ENCRYPTION_KEY = Buffer.from('a'.repeat(32)).toString('base64');
  process.env.FEATURE_SOS = 'true';
  process.env.FEATURE_MATERIAL_HELP = 'true';
  process.env.FEATURE_COMPANION = 'true';
});

/**
 * Security tests for SOS module.
 *
 * These tests verify authorization checks that prevent:
 * 1. Non-owner viewing SOS details
 * 2. Non-requester injecting fake location points
 * 3. Broadcast leaking sensitive data (requestId, coordinates)
 */
describe('SOS Security', () => {
  // ── Location update: requester-only enforcement ────────────────────────

  describe('recordLocationUpdate — requester ownership check', () => {
    it('allows the original requester to update location', async () => {
      const { SOSService } = await import('../modules/help-request/sos/service.js');

      const mockPrisma = {} as any;
      const mockRedis = {
        get: vi.fn().mockResolvedValue('requester-user-1'),   // sos:active:{id} stores requester ID
        rpush: vi.fn().mockResolvedValue(1),
        expire: vi.fn().mockResolvedValue(1),
        llen: vi.fn().mockResolvedValue(1),                   // below flush threshold
      } as any;

      const service = new SOSService(mockPrisma, mockRedis);

      // Should NOT throw — caller matches stored requester
      await expect(
        service.recordLocationUpdate('req-123', 'requester-user-1', 39.9, 116.3)
      ).resolves.not.toThrow();

      expect(mockRedis.rpush).toHaveBeenCalled();
    });

    it('rejects location update from non-requester', async () => {
      const { SOSService } = await import('../modules/help-request/sos/service.js');

      const mockPrisma = {} as any;
      const mockRedis = {
        get: vi.fn().mockResolvedValue('requester-user-1'),   // real requester is user-1
      } as any;

      const service = new SOSService(mockPrisma, mockRedis);

      // Attacker (user-2) tries to inject fake location
      await expect(
        service.recordLocationUpdate('req-123', 'attacker-user-2', 0, 0)
      ).rejects.toThrow('Only the SOS requester can update location');
    });

    it('silently ignores location update for inactive SOS', async () => {
      const { SOSService } = await import('../modules/help-request/sos/service.js');

      const mockPrisma = {} as any;
      const mockRedis = {
        get: vi.fn().mockResolvedValue(null),                 // SOS not active
        rpush: vi.fn(),
      } as any;

      const service = new SOSService(mockPrisma, mockRedis);

      // Should not throw, but also should not write anything
      await service.recordLocationUpdate('req-123', 'anyone', 39.9, 116.3);
      expect(mockRedis.rpush).not.toHaveBeenCalled();
    });
  });

  // ── Broadcast: no sensitive data in payload ────────────────────────────

  describe('broadcastAlert — no sensitive data leakage', () => {
    it('push notification payload does not contain requestId or coordinates', async () => {
      const { SOSService } = await import('../modules/help-request/sos/service.js');

      let capturedPushPayload: any = null;

      const mockPrisma = {
        $queryRaw: vi.fn().mockResolvedValue([
          { id: 'nearby-user-1', device_token: 'token-1' },
          { id: 'nearby-user-2', device_token: 'token-2' },
        ]),
        timelineEvent: { create: vi.fn().mockResolvedValue({}) },
      } as any;

      const mockRedis = {} as any;

      const service = new SOSService(mockPrisma, mockRedis);

      // Mock the push provider to capture what gets sent
      const { providers } = await import('../providers/index.js');
      const originalPush = providers.push.bind(providers);
      vi.spyOn(providers, 'push').mockImplementation(async () => ({
        sendToDevice: vi.fn().mockResolvedValue({ success: true }),
        sendToDevices: vi.fn().mockImplementation(async (_tokens: string[], params: any) => {
          capturedPushPayload = params;
          return { success: true };
        }),
        sendToTopic: vi.fn().mockResolvedValue({ success: true }),
      }));

      try {
        // Access private method via bracket notation for testing
        const result = await (service as any).broadcastAlert('req-secret-123', 'user-1', 39.9987, 116.3267);

        // Should return user IDs (not count)
        expect(result).toEqual(['nearby-user-1', 'nearby-user-2']);

        // Push payload must NOT contain requestId or coordinates
        expect(capturedPushPayload).toBeDefined();
        expect(capturedPushPayload.data).not.toHaveProperty('requestId');
        expect(capturedPushPayload.data).not.toHaveProperty('latitude');
        expect(capturedPushPayload.data).not.toHaveProperty('longitude');

        // Should only contain generic type indicator
        expect(capturedPushPayload.data).toEqual({ type: 'sos_alert' });
      } finally {
        vi.restoreAllMocks();
      }
    });
  });
});
