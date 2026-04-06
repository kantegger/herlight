import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

const updateProfileSchema = z.object({
  nickname: z.string().min(1).max(20).optional(),
  isHelper: z.boolean().optional(),
  deviceToken: z.string().optional(),
});

const updateLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const addEmergencyContactSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(8).max(20),
  relation: z.string().optional(),
});

export async function userRoutes(app: FastifyInstance) {
  // All routes require authentication
  app.addHook('onRequest', app.authenticate);

  /** PATCH /user/profile — Update user profile */
  app.patch('/user/profile', async (request) => {
    const body = updateProfileSchema.parse(request.body);
    const user = await app.prisma.user.update({
      where: { id: request.user.id },
      data: body,
      select: {
        id: true, nickname: true, isHelper: true, verificationLevel: true, luminanceScore: true,
      },
    });
    return { success: true, user };
  });

  /** POST /user/location — Update current location */
  app.post('/user/location', async (request) => {
    const body = updateLocationSchema.parse(request.body);
    await app.prisma.user.update({
      where: { id: request.user.id },
      data: {
        lastLatitude: body.latitude,
        lastLongitude: body.longitude,
        lastLocationAt: new Date(),
      },
    });
    return { success: true };
  });

  /** GET /user/emergency-contacts — List emergency contacts */
  app.get('/user/emergency-contacts', async (request) => {
    const contacts = await app.prisma.emergencyContact.findMany({
      where: { userId: request.user.id },
      orderBy: { priority: 'asc' },
    });
    return { success: true, contacts };
  });

  /** POST /user/emergency-contacts — Add emergency contact */
  app.post('/user/emergency-contacts', async (request) => {
    const body = addEmergencyContactSchema.parse(request.body);
    const count = await app.prisma.emergencyContact.count({
      where: { userId: request.user.id },
    });
    if (count >= 3) {
      return { success: false, error: 'Maximum 3 emergency contacts allowed' };
    }
    const contact = await app.prisma.emergencyContact.create({
      data: { ...body, userId: request.user.id, priority: count },
    });
    return { success: true, contact };
  });

  /** DELETE /user/emergency-contacts/:id — Remove emergency contact */
  app.delete('/user/emergency-contacts/:id', async (request) => {
    const { id } = request.params as { id: string };
    await app.prisma.emergencyContact.deleteMany({
      where: { id, userId: request.user.id },
    });
    return { success: true };
  });

  /** POST /user/join-community — Join a community by code */
  app.post('/user/join-community', async (request) => {
    const { code } = z.object({ code: z.string() }).parse(request.body);
    const community = await app.prisma.communityCode.findUnique({ where: { code } });
    if (!community || !community.isActive) {
      return { success: false, error: 'Invalid or inactive community code' };
    }
    await app.prisma.user.update({
      where: { id: request.user.id },
      data: { communityCode: code },
    });
    return { success: true, community: { name: community.name } };
  });
}
