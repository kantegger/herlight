import type { FastifyInstance } from 'fastify';
import { createCompanionRequestSchema, confirmArrivalSchema } from './schema.js';
import { CompanionService } from './service.js';
import { providers } from '../../../providers/index.js';

export async function companionRoutes(app: FastifyInstance) {
  const service = new CompanionService(app.prisma, app.redis);

  app.addHook('onRequest', app.authenticate);

  /** POST /help/companion — Create companion request */
  app.post('/help/companion', async (request, reply) => {
    const body = createCompanionRequestSchema.parse(request.body);
    const helpRequest = await service.createRequest(request.user.id, body);

    // Find matching helpers
    const helpers = await service.findMatchingHelpers(request.user.id, body.latitude, body.longitude);

    if (helpers.length > 0) {
      const push = await providers.push();
      const tokens = helpers.map(h => h.device_token).filter((t): t is string => !!t);
      if (tokens.length > 0) {
        await push.sendToDevices(tokens, {
          title: '有人需要陪伴',
          body: body.companionScene
            ? `场景：${body.companionScene}`
            : '附近有人需要陪伴同行',
          data: { requestId: helpRequest.id, type: 'companion' },
          priority: 'normal',
        });
      }
    }

    return reply.status(201).send({
      success: true,
      request: helpRequest,
      matchedHelpers: helpers.length,
    });
  });

  /** POST /help/companion/:id/accept — Accept companion request */
  app.post('/help/companion/:id/accept', async (request) => {
    const { id } = request.params as { id: string };
    const updated = await service.acceptRequest(id, request.user.id);

    // Notify requester
    const requester = await app.prisma.user.findUnique({
      where: { id: updated.requesterId },
      select: { deviceToken: true },
    });
    if (requester?.deviceToken) {
      const push = await providers.push();
      await push.sendToDevice({
        deviceToken: requester.deviceToken,
        title: '陪伴者已确认',
        body: '有人接受了您的陪伴请求',
        data: { requestId: id, type: 'companion_accepted' },
      });
    }

    return { success: true, request: updated };
  });

  /** POST /help/companion/:id/start — Start companion session (departure) */
  app.post('/help/companion/:id/start', async (request) => {
    const { id } = request.params as { id: string };
    const updated = await service.startSession(id, request.user.id);

    // Notify both parties to join the realtime room
    app.io?.to(`user:${updated.requesterId}`).emit('companion:started', { requestId: id });
    if (updated.helperId) {
      app.io?.to(`user:${updated.helperId}`).emit('companion:started', { requestId: id });
    }

    return { success: true, request: updated };
  });

  /** POST /help/companion/:id/arrive — Confirm safe arrival */
  app.post('/help/companion/:id/arrive', async (request) => {
    const { id } = request.params as { id: string };
    const body = confirmArrivalSchema.parse(request.body);
    const updated = await service.confirmArrival(id, request.user.id, body.latitude, body.longitude);
    return { success: true, request: updated };
  });

  /** POST /help/companion/:id/cancel — Cancel request */
  app.post('/help/companion/:id/cancel', async (request) => {
    const { id } = request.params as { id: string };
    const { reason } = (request.body as { reason?: string }) || {};
    const updated = await service.cancelRequest(id, request.user.id, reason);
    return { success: true, request: updated };
  });

  /** GET /help/companion/:id — Get request details */
  app.get('/help/companion/:id', async (request) => {
    const { id } = request.params as { id: string };
    const req = await app.prisma.helpRequest.findUnique({
      where: { id },
      include: {
        requester: { select: { id: true, nickname: true, verificationLevel: true, luminanceScore: true } },
        helper: { select: { id: true, nickname: true, verificationLevel: true, luminanceScore: true } },
        timelineEvents: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!req) return { success: false, error: 'Request not found' };

    // Only participants can see full details
    if (req.requesterId !== request.user.id && req.helperId !== request.user.id) {
      return {
        success: true,
        request: {
          id: req.id, type: req.type, status: req.status,
          companionScene: req.companionScene, createdAt: req.createdAt,
        },
      };
    }

    return { success: true, request: req };
  });
}
