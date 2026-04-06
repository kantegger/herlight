import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SOSService } from './service.js';

const triggerSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export async function sosRoutes(app: FastifyInstance) {
  const service = new SOSService(app.prisma, app.redis);

  app.addHook('onRequest', app.authenticate);

  /**
   * POST /help/sos/trigger — Trigger SOS emergency
   *
   * This is the most critical endpoint. It:
   * 1. Creates an SOS request
   * 2. Starts location tracking
   * 3. Notifies emergency contacts
   * 4. Broadcasts to nearby users
   * 5. Optionally schedules auto-dial
   */
  app.post('/help/sos/trigger', async (request, reply) => {
    const body = triggerSchema.parse(request.body);
    const result = await service.trigger(request.user.id, body.latitude, body.longitude);

    // Notify nearby users via Socket.IO — targeted to their personal rooms, no coordinates
    if (app.io && result.nearbyUserIds.length > 0) {
      for (const uid of result.nearbyUserIds) {
        app.io.to(`user:${uid}`).emit('sos:alert', {
          type: 'sos_nearby',
          timestamp: new Date().toISOString(),
          // No requestId, no coordinates — user must opt in to help via push notification deep link
        });
      }
    }

    return reply.status(201).send({
      success: true,
      request: result.request,
      actions: result.actions,
    });
  });

  /** POST /help/sos/:id/cancel — Cancel SOS */
  app.post('/help/sos/:id/cancel', async (request) => {
    const { id } = request.params as { id: string };
    const { reason } = (request.body as { reason?: string }) || {};
    const updated = await service.cancel(id, request.user.id, reason);
    return { success: true, request: updated };
  });

  /** POST /help/sos/:id/location — Update location during SOS (requester only) */
  app.post('/help/sos/:id/location', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = triggerSchema.parse(request.body);
    try {
      await service.recordLocationUpdate(id, request.user.id, body.latitude, body.longitude);
      return { success: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      if (message.includes('Only the SOS requester')) {
        return reply.status(403).send({ success: false, error: message });
      }
      throw err;
    }
  });

  /** GET /help/sos/:id — Get SOS status (owner or admin only) */
  app.get('/help/sos/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const req = await app.prisma.helpRequest.findUnique({
      where: { id },
      include: {
        requester: { select: { id: true, nickname: true } },
        timelineEvents: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!req) return { success: false, error: 'Request not found' };

    // Object-level authorization: only the requester or admin/auditor can view SOS details
    const isOwner = req.requesterId === request.user.id;
    const isAdmin = request.user.role === 'ADMIN' || request.user.role === 'AUDITOR';
    if (!isOwner && !isAdmin) {
      return reply.status(403).send({ success: false, error: 'Not authorized to view this SOS request' });
    }

    return { success: true, request: req };
  });
}
