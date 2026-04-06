import type { FastifyInstance } from 'fastify';
import { createMaterialRequestSchema, acceptRequestSchema } from './schema.js';
import { MaterialHelpService } from './service.js';
import { providers } from '../../../providers/index.js';
import { env } from '../../../config/index.js';

export async function materialHelpRoutes(app: FastifyInstance) {
  const service = new MaterialHelpService(app.prisma, app.redis);

  app.addHook('onRequest', app.authenticate);

  /** POST /help/material — Create material help request */
  app.post('/help/material', async (request, reply) => {
    const body = createMaterialRequestSchema.parse(request.body);
    const helpRequest = await service.createRequest(request.user.id, body);

    // Find nearby helpers and push notifications
    const helpers = await service.findNearbyHelpers(body.latitude, body.longitude, request.user.id);

    if (helpers.length > 0) {
      const push = await providers.push();
      const deviceTokens = helpers.map(h => h.deviceToken).filter((t): t is string => !!t);
      if (deviceTokens.length > 0) {
        await push.sendToDevices(deviceTokens, {
          title: '附近有人需要帮助',
          body: `需要${materialTypeLabel(body.materialType)}，距您 ${Math.round(helpers[0].distance)}m`,
          data: { requestId: helpRequest.id, type: 'material' },
          priority: 'normal',
        });
      }

      // Also notify via Socket.IO (handled by realtime layer)
      app.io?.to(`geo:nearby`).emit('help:new', {
        id: helpRequest.id,
        type: 'MATERIAL',
        materialType: body.materialType,
        latitude: body.latitude,
        longitude: body.longitude,
        createdAt: helpRequest.createdAt,
      });
    }

    return reply.status(201).send({
      success: true,
      request: helpRequest,
      nearbyHelpers: helpers.length,
    });
  });

  /** POST /help/material/:id/accept — Accept a request */
  app.post('/help/material/:id/accept', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = acceptRequestSchema.parse(request.body);
    const updated = await service.acceptRequest(id, request.user.id, body.latitude, body.longitude);

    // Notify requester
    const requester = await app.prisma.user.findUnique({
      where: { id: updated.requesterId },
      select: { deviceToken: true },
    });
    if (requester?.deviceToken) {
      const push = await providers.push();
      await push.sendToDevice({
        deviceToken: requester.deviceToken,
        title: '有人来帮你了！',
        body: '帮助者已接受您的请求，正在前往',
        data: { requestId: id, type: 'material_accepted' },
      });
    }

    return reply.send({ success: true, request: updated });
  });

  /** POST /help/material/:id/complete — Confirm completion */
  app.post('/help/material/:id/complete', async (request) => {
    const { id } = request.params as { id: string };
    const updated = await service.completeRequest(id, request.user.id);
    return { success: true, request: updated };
  });

  /** POST /help/material/:id/cancel — Cancel request */
  app.post('/help/material/:id/cancel', async (request) => {
    const { id } = request.params as { id: string };
    const { reason } = (request.body as { reason?: string }) || {};
    const updated = await service.cancelRequest(id, request.user.id, reason);
    return { success: true, request: updated };
  });

  /** GET /help/material/:id — Get request details */
  app.get('/help/material/:id', async (request) => {
    const { id } = request.params as { id: string };
    const result = await service.getRequest(id, request.user.id);
    return { success: true, request: result };
  });

  /** GET /help/material/nearby — Get nearby pending requests (for helpers) */
  app.get('/help/material/nearby', async (request) => {
    const { latitude, longitude } = request.query as { latitude: string; longitude: string };
    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);
    if (isNaN(lat) || isNaN(lng)) {
      return { success: false, error: 'Invalid coordinates' };
    }

    const requests = await app.prisma.$queryRaw<Array<{
      id: string;
      material_type: string;
      material_note: string | null;
      latitude: number;
      longitude: number;
      distance: number;
      created_at: Date;
    }>>`
      SELECT id, "materialType" as material_type, "materialNote" as material_note,
        latitude, longitude,
        ST_Distance(
          ST_MakePoint(longitude, latitude)::geography,
          ST_MakePoint(${lng}, ${lat})::geography
        ) as distance,
        "createdAt" as created_at
      FROM "HelpRequest"
      WHERE type = 'MATERIAL'
        AND status = 'PENDING'
        AND "expiresAt" > NOW()
        AND ST_DWithin(
          ST_MakePoint(longitude, latitude)::geography,
          ST_MakePoint(${lng}, ${lat})::geography,
          ${env.MATCH_MATERIAL_RADIUS}
        )
      ORDER BY distance ASC
      LIMIT 20
    `;

    return { success: true, requests };
  });
}

function materialTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    SANITARY_PAD: '卫生巾',
    TISSUE: '纸巾',
    MEDICINE: '药品',
    POWER_BANK: '充电宝',
    OTHER: '其他物资',
  };
  return labels[type] || '物资';
}
