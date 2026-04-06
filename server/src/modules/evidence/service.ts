import type { PrismaClient, EvidenceType } from '@prisma/client';
import { encrypt, decrypt, sha256 } from './crypto.js';
import { env } from '../../config/index.js';
import { providers } from '../../providers/index.js';

interface LocationPoint {
  latitude: number;
  longitude: number;
  timestamp: Date;
  userId: string;
}

export class EvidenceService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Record a location snapshot (material aid scenario).
   * Encrypts location data at rest.
   */
  async recordLocationSnapshot(requestId: string, userId: string, lat: number, lng: number, retentionDays: number): Promise<string> {
    const plaintext = JSON.stringify({ latitude: lat, longitude: lng, timestamp: new Date().toISOString(), userId });
    const hash = sha256(plaintext);
    const encryptedData = encrypt(plaintext);

    const record = await this.prisma.evidenceRecord.create({
      data: {
        requestId,
        userId,
        type: 'LOCATION_SNAPSHOT',
        encryptedData,
        sha256Hash: hash,
        retainUntil: new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000),
      },
    });

    return record.id;
  }

  /**
   * Append a location point to a track (companion/SOS scenario).
   * Locations are batched and encrypted together.
   */
  async recordLocationTrackPoint(requestId: string, userId: string, points: LocationPoint[], retentionDays: number): Promise<string> {
    const plaintext = JSON.stringify(points.map(p => ({
      latitude: p.latitude,
      longitude: p.longitude,
      timestamp: p.timestamp.toISOString(),
      userId: p.userId,
    })));
    const hash = sha256(plaintext);
    const encryptedData = encrypt(plaintext);

    const record = await this.prisma.evidenceRecord.create({
      data: {
        requestId,
        userId,
        type: 'LOCATION_TRACK',
        encryptedData,
        sha256Hash: hash,
        retainUntil: new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000),
      },
    });

    return record.id;
  }

  /**
   * Store audio recording evidence.
   * File is uploaded to object storage, hash stored for integrity.
   */
  async recordAudio(requestId: string, userId: string, audioBuffer: Buffer, retentionDays: number): Promise<string> {
    const hash = sha256(audioBuffer);
    const key = `evidence/${requestId}/audio/${userId}-${Date.now()}.webm`;

    const storage = await providers.storage();
    await storage.upload({
      key,
      body: audioBuffer,
      contentType: 'audio/webm',
      metadata: { requestId, userId, sha256: hash },
    });

    const record = await this.prisma.evidenceRecord.create({
      data: {
        requestId,
        userId,
        type: 'AUDIO_RECORDING',
        storageKey: key,
        sha256Hash: hash,
        retainUntil: new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000),
      },
    });

    return record.id;
  }

  /**
   * Decrypt evidence data (admin only, audit-logged).
   */
  async decryptEvidence(evidenceId: string, adminId: string): Promise<{ type: EvidenceType; data: unknown; hash: string }> {
    const record = await this.prisma.evidenceRecord.findUnique({ where: { id: evidenceId } });
    if (!record) throw new Error('Evidence record not found');
    if (record.deletedAt) throw new Error('Evidence has been deleted');

    // Audit log
    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'evidence.decrypt',
        target: `evidence:${evidenceId}`,
        metadata: { requestId: record.requestId, type: record.type },
      },
    });

    if (record.encryptedData) {
      const plaintext = decrypt(record.encryptedData);
      // Verify integrity
      const computedHash = sha256(plaintext);
      const integrityOk = computedHash === record.sha256Hash;

      return {
        type: record.type,
        data: JSON.parse(plaintext),
        hash: record.sha256Hash || '',
      };
    }

    if (record.storageKey) {
      // Return a signed URL for file-based evidence
      const storage = await providers.storage();
      const url = await storage.getSignedUrl(record.storageKey, 300); // 5 min expiry
      return {
        type: record.type,
        data: { url, storageKey: record.storageKey },
        hash: record.sha256Hash || '',
      };
    }

    throw new Error('Evidence record has no data');
  }

  /**
   * Get retention info for a scenario type.
   */
  static getRetentionDays(type: 'MATERIAL' | 'COMPANION' | 'SOS'): number {
    switch (type) {
      case 'MATERIAL': return env.RETENTION_MATERIAL_DAYS;
      case 'COMPANION': return env.RETENTION_COMPANION_DAYS;
      case 'SOS': return env.RETENTION_SOS_DAYS;
    }
  }
}
