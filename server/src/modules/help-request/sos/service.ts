import type { PrismaClient, HelpRequest } from '@prisma/client';
import type { Redis } from 'ioredis';
import { env } from '../../../config/index.js';
import { EvidenceService } from '../../evidence/service.js';
import { providers } from '../../../providers/index.js';

/**
 * SOS Service
 *
 * Handles the emergency SOS flow:
 * 1. User triggers SOS
 * 2. System starts location tracking
 * 3. Emergency contacts notified via SMS
 * 4. Nearby users receive broadcast alert
 * 5. Optional: auto-dial emergency services after delay
 *
 * ⚠️  This module is disabled by default (FEATURE_SOS=false).
 * Operators must review legal requirements before enabling.
 */
export class SOSService {
  private evidenceService: EvidenceService;

  constructor(
    private prisma: PrismaClient,
    private redis: Redis,
  ) {
    this.evidenceService = new EvidenceService(prisma);
  }

  /**
   * Trigger SOS — the main entry point.
   * Creates the help request, starts evidence collection,
   * notifies contacts, and broadcasts to nearby users.
   */
  async trigger(userId: string, latitude: number, longitude: number): Promise<{
    request: HelpRequest;
    actions: string[];
    nearbyUserIds: string[];
  }> {
    const actions: string[] = [];

    // Create SOS request
    const request = await this.prisma.helpRequest.create({
      data: {
        type: 'SOS',
        requesterId: userId,
        latitude,
        longitude,
        status: 'IN_PROGRESS',
        sosActive: true,
        sosTriggeredAt: new Date(),
      },
    });

    await this.prisma.timelineEvent.create({
      data: { requestId: request.id, action: 'SOS_TRIGGERED', actorId: userId },
    });
    actions.push('sos_triggered');

    // Record initial location evidence
    const retentionDays = EvidenceService.getRetentionDays('SOS');
    await this.evidenceService.recordLocationSnapshot(request.id, userId, latitude, longitude, retentionDays);
    actions.push('location_recorded');

    // Start location tracking key in Redis (for periodic collection)
    await this.redis.setex(`sos:active:${request.id}`, 7200, userId); // 2 hour max
    await this.redis.setex(`sos:tracking:${request.id}`, 7200, JSON.stringify({
      userId, startedAt: new Date().toISOString(), interval: env.LOCATION_SAMPLE_INTERVAL,
    }));

    // Notify emergency contacts
    const contactActions = await this.notifyEmergencyContacts(request.id, userId, latitude, longitude);
    actions.push(...contactActions);

    // Broadcast to nearby users (returns their IDs for targeted Socket.IO emission)
    const nearbyUserIds = await this.broadcastAlert(request.id, userId, latitude, longitude);
    if (nearbyUserIds.length > 0) {
      actions.push(`broadcast_sent_to_${nearbyUserIds.length}_users`);
    }

    // Alert administrators
    const escalation = await providers.escalation();
    await escalation.alertAdministrators({
      userId, requestId: request.id, latitude, longitude, timestamp: new Date(),
    });
    actions.push('admin_alerted');

    // Schedule auto-dial if enabled
    if (env.FEATURE_SOS_AUTO_CALL) {
      // Store the auto-dial intent in Redis with 30s delay
      await this.redis.setex(`sos:autodial:${request.id}`, 30, JSON.stringify({
        userId, latitude, longitude, emergencyNumber: '110',
      }));
      actions.push('autodial_scheduled_30s');

      await this.prisma.timelineEvent.create({
        data: {
          requestId: request.id,
          action: 'EMERGENCY_SERVICES_DIALED',
          metadata: { number: '110', delaySeconds: 30, status: 'scheduled' },
        },
      });
    }

    return { request, actions, nearbyUserIds };
  }

  /** Notify emergency contacts via SMS */
  private async notifyEmergencyContacts(requestId: string, userId: string, lat: number, lng: number): Promise<string[]> {
    const actions: string[] = [];
    const contacts = await this.prisma.emergencyContact.findMany({
      where: { userId },
      orderBy: { priority: 'asc' },
    });

    if (contacts.length === 0) {
      actions.push('no_emergency_contacts');
      return actions;
    }

    const sms = await providers.sms();
    const locationUrl = `https://maps.google.com/?q=${lat},${lng}`;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { nickname: true } });
    const message = `[SOS] ${user?.nickname || 'Someone'} triggered an emergency alert. They may need help.`;

    for (const contact of contacts) {
      await sms.sendSOSAlert(contact.phone, message, locationUrl);
      actions.push(`notified_contact_${contact.name}`);
    }

    const escalation = await providers.escalation();
    await escalation.notifyEmergencyContacts({
      userId, requestId, latitude: lat, longitude: lng, timestamp: new Date(),
    });

    await this.prisma.timelineEvent.create({
      data: {
        requestId,
        action: 'EMERGENCY_CONTACTS_NOTIFIED',
        actorId: userId,
        metadata: { contactCount: contacts.length },
      },
    });

    return actions;
  }

  /** Broadcast SOS alert to nearby active users, returns their user IDs */
  private async broadcastAlert(requestId: string, userId: string, lat: number, lng: number): Promise<string[]> {
    const radius = env.MATCH_SOS_BROADCAST_RADIUS;

    const nearbyUsers = await this.prisma.$queryRaw<Array<{
      id: string;
      device_token: string | null;
    }>>`
      SELECT id, "deviceToken" as device_token
      FROM "User"
      WHERE id != ${userId}
        AND "lastLatitude" IS NOT NULL
        AND "lastLocationAt" > NOW() - INTERVAL '60 minutes'
        AND ST_DWithin(
          ST_MakePoint("lastLongitude", "lastLatitude")::geography,
          ST_MakePoint(${lng}, ${lat})::geography,
          ${radius}
        )
      LIMIT 100
    `;

    if (nearbyUsers.length > 0) {
      const push = await providers.push();
      const tokens = nearbyUsers.map(u => u.device_token).filter((t): t is string => !!t);
      if (tokens.length > 0) {
        // Push notification contains only a generic message — no requestId, no coordinates
        await push.sendToDevices(tokens, {
          title: 'SOS Alert',
          body: 'Someone nearby needs emergency help',
          data: { type: 'sos_alert' },
          priority: 'high',
        });
      }

      await this.prisma.timelineEvent.create({
        data: {
          requestId,
          action: 'SOS_BROADCAST_SENT',
          metadata: { nearbyCount: nearbyUsers.length, notifiedCount: tokens.length },
        },
      });
    }

    return nearbyUsers.map(u => u.id);
  }

  /** Cancel SOS (false alarm or resolved) */
  async cancel(requestId: string, userId: string, reason?: string): Promise<HelpRequest> {
    const request = await this.prisma.helpRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new Error('Request not found');
    if (request.requesterId !== userId) throw new Error('Only the requester can cancel SOS');
    if (!request.sosActive) throw new Error('SOS is not active');

    const updated = await this.prisma.helpRequest.update({
      where: { id: requestId },
      data: {
        status: 'CANCELLED',
        sosActive: false,
        cancelledAt: new Date(),
        cancelReason: reason || 'User cancelled',
      },
    });

    // Flush remaining buffered location points before cleanup
    await this.flushLocationBuffer(requestId, userId);

    // Clean up Redis keys
    await this.redis.del(
      `sos:active:${requestId}`,
      `sos:tracking:${requestId}`,
      `sos:autodial:${requestId}`,
    );

    await this.prisma.timelineEvent.create({
      data: { requestId, action: 'REQUEST_CANCELLED', actorId: userId, metadata: { reason } },
    });

    return updated;
  }

  /** Record a location update during active SOS (requester only) */
  async recordLocationUpdate(requestId: string, userId: string, lat: number, lng: number): Promise<void> {
    // Verify this SOS is active AND the caller is the original requester
    const activeUserId = await this.redis.get(`sos:active:${requestId}`);
    if (!activeUserId) return;
    if (activeUserId !== userId) {
      throw new Error('Only the SOS requester can update location');
    }

    // Batch location points in Redis, flush to evidence periodically
    const batchKey = `sos:locations:${requestId}`;
    await this.redis.rpush(batchKey, JSON.stringify({
      latitude: lat, longitude: lng, timestamp: new Date().toISOString(), userId,
    }));
    await this.redis.expire(batchKey, 7200);

    // Flush every 10 points
    const count = await this.redis.llen(batchKey);
    if (count >= 10) {
      await this.flushLocationBuffer(requestId, userId);
    }
  }

  /** Flush any remaining buffered location points to encrypted evidence storage */
  private async flushLocationBuffer(requestId: string, userId: string): Promise<void> {
    const batchKey = `sos:locations:${requestId}`;
    const points = await this.redis.lrange(batchKey, 0, -1);
    if (points.length === 0) return;

    await this.redis.del(batchKey);

    const parsed = points.map(p => {
      const d = JSON.parse(p);
      return { latitude: d.latitude, longitude: d.longitude, timestamp: new Date(d.timestamp), userId: d.userId };
    });

    const retentionDays = EvidenceService.getRetentionDays('SOS');
    await this.evidenceService.recordLocationTrackPoint(requestId, userId, parsed, retentionDays);
  }
}
