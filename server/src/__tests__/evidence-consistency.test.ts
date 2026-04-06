import { describe, it, expect, beforeAll, vi } from 'vitest';

// Set required env vars before importing
beforeAll(() => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.JWT_SECRET = 'test-jwt-secret-minimum-16-chars';
  process.env.EVIDENCE_ENCRYPTION_KEY = Buffer.from('a'.repeat(32)).toString('base64');
  process.env.FEATURE_SOS = 'false';
  process.env.FEATURE_MATERIAL_HELP = 'true';
  process.env.FEATURE_COMPANION = 'true';
});

/**
 * Tests that evidence created by all modules goes through the encryption pipeline.
 *
 * Previously, MaterialHelpService bypassed EvidenceService and stored plaintext JSON
 * in the encryptedData field. These tests verify the fix.
 */
describe('Evidence Consistency', () => {
  describe('EvidenceService.recordLocationSnapshot — encryption round-trip', () => {
    it('stores encrypted data that can be decrypted back', async () => {
      const { EvidenceService } = await import('../modules/evidence/service.js');
      const { decrypt } = await import('../modules/evidence/crypto.js');

      let storedRecord: any = null;

      const mockPrisma = {
        evidenceRecord: {
          create: vi.fn().mockImplementation(({ data }) => {
            storedRecord = data;
            return Promise.resolve({ id: 'ev-1', ...data });
          }),
        },
      } as any;

      const service = new EvidenceService(mockPrisma);
      await service.recordLocationSnapshot('req-1', 'user-1', 39.9987, 116.3267, 7);

      // Verify it was stored
      expect(storedRecord).not.toBeNull();
      expect(storedRecord.type).toBe('LOCATION_SNAPSHOT');

      // encryptedData should NOT be parseable as JSON (it's encrypted base64)
      expect(() => JSON.parse(storedRecord.encryptedData)).toThrow();

      // sha256Hash should be set
      expect(storedRecord.sha256Hash).toBeDefined();
      expect(storedRecord.sha256Hash.length).toBe(64); // hex SHA-256

      // Decrypting should yield the original location data
      const plaintext = decrypt(storedRecord.encryptedData);
      const data = JSON.parse(plaintext);
      expect(data.latitude).toBe(39.9987);
      expect(data.longitude).toBe(116.3267);
      expect(data.userId).toBe('user-1');
    });
  });

  describe('MaterialHelpService.acceptRequest — uses EvidenceService', () => {
    it('creates encrypted evidence records on accept', async () => {
      const { MaterialHelpService } = await import('../modules/help-request/material/service.js');
      const { decrypt } = await import('../modules/evidence/crypto.js');

      const createdRecords: any[] = [];

      const mockPrisma = {
        helpRequest: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'req-1',
            requesterId: 'requester-1',
            status: 'PENDING',
            latitude: 39.9987,
            longitude: 116.3267,
          }),
          update: vi.fn().mockResolvedValue({
            id: 'req-1',
            status: 'ACCEPTED',
            helperId: 'helper-1',
          }),
        },
        evidenceRecord: {
          create: vi.fn().mockImplementation(({ data }) => {
            createdRecords.push(data);
            return Promise.resolve({ id: `ev-${createdRecords.length}`, ...data });
          }),
        },
        timelineEvent: {
          create: vi.fn().mockResolvedValue({}),
        },
      } as any;

      const mockRedis = {} as any;
      const service = new MaterialHelpService(mockPrisma, mockRedis);

      await service.acceptRequest('req-1', 'helper-1', 39.9990, 116.3300);

      // Should have created exactly 2 evidence records (requester + helper)
      expect(createdRecords.length).toBe(2);

      // Both records should have encrypted (non-JSON-parseable) data
      for (const record of createdRecords) {
        expect(record.type).toBe('LOCATION_SNAPSHOT');
        expect(record.sha256Hash).toBeDefined();
        expect(record.sha256Hash.length).toBe(64);

        // Must NOT be parseable as plain JSON — it's AES-GCM encrypted
        expect(() => JSON.parse(record.encryptedData)).toThrow();

        // Must be decryptable
        const plaintext = decrypt(record.encryptedData);
        const data = JSON.parse(plaintext);
        expect(data).toHaveProperty('latitude');
        expect(data).toHaveProperty('longitude');
        expect(data).toHaveProperty('userId');
      }

      // Verify first record is requester, second is helper
      const req = JSON.parse(decrypt(createdRecords[0].encryptedData));
      const hlp = JSON.parse(decrypt(createdRecords[1].encryptedData));
      expect(req.userId).toBe('requester-1');
      expect(hlp.userId).toBe('helper-1');
    });
  });
});
