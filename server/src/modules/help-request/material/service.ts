import type { PrismaClient, HelpRequest } from '@prisma/client';
import type { Redis } from 'ioredis';
import { env } from '../../../config/index.js';
import { EvidenceService } from '../../evidence/service.js';
import type { CreateMaterialRequestInput } from './schema.js';

const MATERIAL_EXPIRY_MINUTES = 30;

export class MaterialHelpService {
  private evidenceService: EvidenceService;

  constructor(
    private prisma: PrismaClient,
    private redis: Redis,
  ) {
    this.evidenceService = new EvidenceService(prisma);
  }

  /** Create a new material help request */
  async createRequest(requesterId: string, input: CreateMaterialRequestInput): Promise<HelpRequest> {
    const expiresAt = new Date(Date.now() + MATERIAL_EXPIRY_MINUTES * 60 * 1000);

    const request = await this.prisma.helpRequest.create({
      data: {
        type: 'MATERIAL',
        requesterId,
        latitude: input.latitude,
        longitude: input.longitude,
        address: input.address,
        materialType: input.materialType,
        materialNote: input.materialNote,
        expiresAt,
      },
    });

    // Record timeline event
    await this.prisma.timelineEvent.create({
      data: {
        requestId: request.id,
        action: 'REQUEST_CREATED',
        actorId: requesterId,
        metadata: { materialType: input.materialType },
      },
    });

    return request;
  }

  /** Find nearby active helpers within radius */
  async findNearbyHelpers(latitude: number, longitude: number, excludeUserId: string): Promise<Array<{ id: string; deviceToken: string | null; distance: number }>> {
    const radiusMeters = env.MATCH_MATERIAL_RADIUS;

    // Use raw SQL with PostGIS for efficient geo query
    const helpers = await this.prisma.$queryRaw<Array<{
      id: string;
      device_token: string | null;
      distance: number;
    }>>`
      SELECT id, "deviceToken" as device_token,
        ST_Distance(
          ST_MakePoint("lastLongitude", "lastLatitude")::geography,
          ST_MakePoint(${longitude}, ${latitude})::geography
        ) as distance
      FROM "User"
      WHERE "isHelper" = true
        AND id != ${excludeUserId}
        AND "lastLatitude" IS NOT NULL
        AND "lastLongitude" IS NOT NULL
        AND "lastLocationAt" > NOW() - INTERVAL '30 minutes'
        AND ST_DWithin(
          ST_MakePoint("lastLongitude", "lastLatitude")::geography,
          ST_MakePoint(${longitude}, ${latitude})::geography,
          ${radiusMeters}
        )
      ORDER BY distance ASC
      LIMIT 50
    `;

    return helpers.map(h => ({
      id: h.id,
      deviceToken: h.device_token,
      distance: h.distance,
    }));
  }

  /** Helper accepts a request */
  async acceptRequest(requestId: string, helperId: string, helperLat: number, helperLng: number): Promise<HelpRequest> {
    const request = await this.prisma.helpRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new Error('Request not found');
    if (request.status !== 'PENDING') throw new Error('Request is no longer available');
    if (request.requesterId === helperId) throw new Error('Cannot accept your own request');

    const updated = await this.prisma.helpRequest.update({
      where: { id: requestId },
      data: {
        helperId,
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
    });

    // Create encrypted location snapshot evidence for both parties
    await this.evidenceService.recordLocationSnapshot(
      requestId, request.requesterId, request.latitude, request.longitude, env.RETENTION_MATERIAL_DAYS,
    );
    await this.evidenceService.recordLocationSnapshot(
      requestId, helperId, helperLat, helperLng, env.RETENTION_MATERIAL_DAYS,
    );

    await this.prisma.timelineEvent.create({
      data: {
        requestId,
        action: 'HELPER_ACCEPTED',
        actorId: helperId,
      },
    });

    return updated;
  }

  /** Complete a request (both parties confirm) */
  async completeRequest(requestId: string, userId: string): Promise<HelpRequest> {
    const request = await this.prisma.helpRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new Error('Request not found');
    if (request.status !== 'ACCEPTED' && request.status !== 'IN_PROGRESS') {
      throw new Error('Request cannot be completed in current state');
    }
    if (request.requesterId !== userId && request.helperId !== userId) {
      throw new Error('Not authorized to complete this request');
    }

    // Track confirmations in Redis (need both parties)
    const confirmKey = `confirm:${requestId}`;
    await this.redis.sadd(confirmKey, userId);
    await this.redis.expire(confirmKey, 3600);
    const confirmCount = await this.redis.scard(confirmKey);

    if (confirmCount >= 2) {
      // Both parties confirmed
      const updated = await this.prisma.helpRequest.update({
        where: { id: requestId },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });

      // Award luminance points to helper
      if (request.helperId) {
        await this.prisma.user.update({
          where: { id: request.helperId },
          data: { luminanceScore: { increment: 10 } },
        });
      }

      await this.prisma.timelineEvent.create({
        data: { requestId, action: 'REQUEST_COMPLETED', actorId: userId },
      });

      await this.redis.del(confirmKey);
      return updated;
    }

    // First confirmation — update status to IN_PROGRESS
    if (request.status === 'ACCEPTED') {
      return this.prisma.helpRequest.update({
        where: { id: requestId },
        data: { status: 'IN_PROGRESS' },
      });
    }
    return request;
  }

  /** Cancel a request */
  async cancelRequest(requestId: string, userId: string, reason?: string): Promise<HelpRequest> {
    const request = await this.prisma.helpRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new Error('Request not found');
    if (request.requesterId !== userId && request.helperId !== userId) {
      throw new Error('Not authorized to cancel this request');
    }

    const updated = await this.prisma.helpRequest.update({
      where: { id: requestId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: reason,
      },
    });

    // Penalize helper who cancels after accepting
    if (request.helperId === userId && request.status === 'ACCEPTED') {
      await this.prisma.user.update({
        where: { id: userId },
        data: { luminanceScore: { decrement: 5 } },
      });
    }

    await this.prisma.timelineEvent.create({
      data: {
        requestId,
        action: 'REQUEST_CANCELLED',
        actorId: userId,
        metadata: { reason },
      },
    });

    return updated;
  }

  /** Get request details with timeline */
  async getRequest(requestId: string, userId: string) {
    const request = await this.prisma.helpRequest.findUnique({
      where: { id: requestId },
      include: {
        requester: { select: { id: true, nickname: true, verificationLevel: true, luminanceScore: true } },
        helper: { select: { id: true, nickname: true, verificationLevel: true, luminanceScore: true } },
        timelineEvents: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!request) throw new Error('Request not found');
    if (request.requesterId !== userId && request.helperId !== userId) {
      // For non-participants, only show limited info
      return {
        id: request.id,
        type: request.type,
        status: request.status,
        materialType: request.materialType,
        // Show direction/distance instead of exact location
        createdAt: request.createdAt,
      };
    }

    return request;
  }
}
