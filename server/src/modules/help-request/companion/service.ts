import type { PrismaClient, HelpRequest } from '@prisma/client';
import type { Redis } from 'ioredis';
import { env } from '../../../config/index.js';
import { EvidenceService } from '../../evidence/service.js';
import type { CreateCompanionRequestInput } from './schema.js';

const COMPANION_EXPIRY_MINUTES = 120;
const TIMEOUT_WARNING_MINUTES = 30; // After expected arrival
const TIMEOUT_ESCALATE_MINUTES = 60; // Notify emergency contacts

export class CompanionService {
  private evidenceService: EvidenceService;

  constructor(
    private prisma: PrismaClient,
    private redis: Redis,
  ) {
    this.evidenceService = new EvidenceService(prisma);
  }

  /** Create a companion request */
  async createRequest(requesterId: string, input: CreateCompanionRequestInput): Promise<HelpRequest> {
    // Verify user is at least VERIFIED level
    const user = await this.prisma.user.findUnique({ where: { id: requesterId } });
    if (!user) throw new Error('User not found');
    if (user.verificationLevel === 'BASIC') {
      throw new Error('Companion requests require verified identity. Please complete identity verification first.');
    }

    const expiresAt = new Date(Date.now() + COMPANION_EXPIRY_MINUTES * 60 * 1000);

    const request = await this.prisma.helpRequest.create({
      data: {
        type: 'COMPANION',
        requesterId,
        latitude: input.latitude,
        longitude: input.longitude,
        address: input.address,
        destinationLatitude: input.destinationLatitude,
        destinationLongitude: input.destinationLongitude,
        destinationAddress: input.destinationAddress,
        departureTime: input.departureTime ? new Date(input.departureTime) : null,
        companionScene: input.companionScene,
        expiresAt,
      },
    });

    await this.prisma.timelineEvent.create({
      data: {
        requestId: request.id,
        action: 'REQUEST_CREATED',
        actorId: requesterId,
        metadata: { scene: input.companionScene },
      },
    });

    return request;
  }

  /** Find matching helpers: same community preferred, verified, sorted by proximity + trust */
  async findMatchingHelpers(requesterId: string, lat: number, lng: number) {
    const requester = await this.prisma.user.findUnique({ where: { id: requesterId } });
    const radiusMeters = env.MATCH_COMPANION_RADIUS;

    const helpers = await this.prisma.$queryRaw<Array<{
      id: string;
      nickname: string;
      verification_level: string;
      luminance_score: number;
      community_code: string | null;
      device_token: string | null;
      distance: number;
    }>>`
      SELECT id, nickname, "verificationLevel" as verification_level,
        "luminanceScore" as luminance_score, "communityCode" as community_code,
        "deviceToken" as device_token,
        ST_Distance(
          ST_MakePoint("lastLongitude", "lastLatitude")::geography,
          ST_MakePoint(${lng}, ${lat})::geography
        ) as distance
      FROM "User"
      WHERE "isHelper" = true
        AND id != ${requesterId}
        AND "verificationLevel" != 'BASIC'
        AND "lastLatitude" IS NOT NULL
        AND "lastLocationAt" > NOW() - INTERVAL '60 minutes'
        AND ST_DWithin(
          ST_MakePoint("lastLongitude", "lastLatitude")::geography,
          ST_MakePoint(${lng}, ${lat})::geography,
          ${radiusMeters}
        )
      ORDER BY
        CASE WHEN "communityCode" = ${requester?.communityCode || ''} THEN 0 ELSE 1 END,
        "luminanceScore" DESC,
        distance ASC
      LIMIT 30
    `;

    return helpers;
  }

  /** Helper accepts a companion request */
  async acceptRequest(requestId: string, helperId: string): Promise<HelpRequest> {
    const request = await this.prisma.helpRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new Error('Request not found');
    if (request.status !== 'PENDING') throw new Error('Request is no longer available');
    if (request.requesterId === helperId) throw new Error('Cannot accept your own request');

    // Verify helper is at least VERIFIED
    const helper = await this.prisma.user.findUnique({ where: { id: helperId } });
    if (!helper || helper.verificationLevel === 'BASIC') {
      throw new Error('Companion helpers must be verified');
    }

    const updated = await this.prisma.helpRequest.update({
      where: { id: requestId },
      data: { helperId, status: 'ACCEPTED', acceptedAt: new Date() },
    });

    await this.prisma.timelineEvent.create({
      data: { requestId, action: 'HELPER_ACCEPTED', actorId: helperId },
    });

    return updated;
  }

  /** Start the companion session (departure) — activates location sharing + recording */
  async startSession(requestId: string, userId: string): Promise<HelpRequest> {
    const request = await this.prisma.helpRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new Error('Request not found');
    if (request.status !== 'ACCEPTED') throw new Error('Request must be accepted first');
    if (request.requesterId !== userId && request.helperId !== userId) {
      throw new Error('Not authorized');
    }

    const retentionDays = EvidenceService.getRetentionDays('COMPANION');

    // Create initial location evidence records for both parties
    await this.evidenceService.recordLocationSnapshot(
      requestId, request.requesterId, request.latitude, request.longitude, retentionDays,
    );

    const updated = await this.prisma.helpRequest.update({
      where: { id: requestId },
      data: { status: 'IN_PROGRESS' },
    });

    await this.prisma.timelineEvent.create({
      data: { requestId, action: 'LOCATION_SHARING_STARTED', actorId: userId },
    });

    // Set up timeout warning in Redis
    const warningKey = `companion:warning:${requestId}`;
    const escalateKey = `companion:escalate:${requestId}`;
    await this.redis.setex(warningKey, TIMEOUT_WARNING_MINUTES * 60, '1');
    await this.redis.setex(escalateKey, TIMEOUT_ESCALATE_MINUTES * 60, '1');

    return updated;
  }

  /** Requester confirms safe arrival */
  async confirmArrival(requestId: string, userId: string, lat: number, lng: number): Promise<HelpRequest> {
    const request = await this.prisma.helpRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new Error('Request not found');
    if (request.requesterId !== userId) throw new Error('Only requester can confirm arrival');
    if (request.status !== 'IN_PROGRESS') throw new Error('Session not active');

    // Record final location
    const retentionDays = EvidenceService.getRetentionDays('COMPANION');
    await this.evidenceService.recordLocationSnapshot(requestId, userId, lat, lng, retentionDays);

    const updated = await this.prisma.helpRequest.update({
      where: { id: requestId },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });

    // Award helper
    if (request.helperId) {
      await this.prisma.user.update({
        where: { id: request.helperId },
        data: { luminanceScore: { increment: 10 } },
      });
    }

    await this.prisma.timelineEvent.create({
      data: { requestId, action: 'ARRIVAL_CONFIRMED', actorId: userId },
    });

    // Clean up timeout keys
    await this.redis.del(`companion:warning:${requestId}`, `companion:escalate:${requestId}`);

    return updated;
  }

  /** Cancel companion request */
  async cancelRequest(requestId: string, userId: string, reason?: string): Promise<HelpRequest> {
    const request = await this.prisma.helpRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new Error('Request not found');
    if (request.requesterId !== userId && request.helperId !== userId) {
      throw new Error('Not authorized');
    }

    const updated = await this.prisma.helpRequest.update({
      where: { id: requestId },
      data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason },
    });

    if (request.helperId === userId && request.status === 'ACCEPTED') {
      await this.prisma.user.update({
        where: { id: userId },
        data: { luminanceScore: { decrement: 5 } },
      });
    }

    await this.prisma.timelineEvent.create({
      data: { requestId, action: 'REQUEST_CANCELLED', actorId: userId, metadata: { reason } },
    });

    await this.redis.del(`companion:warning:${requestId}`, `companion:escalate:${requestId}`);
    return updated;
  }
}
