import type { FastifyInstance } from 'fastify';
import { sendCodeSchema, verifyCodeSchema } from './schema.js';
import { AuthService } from './service.js';

export async function authRoutes(app: FastifyInstance) {
  const authService = new AuthService(app.prisma, app.redis);

  /** POST /auth/send-code — Send SMS verification code */
  app.post('/auth/send-code', async (request, reply) => {
    const body = sendCodeSchema.parse(request.body);
    await authService.sendVerificationCode(body.phone);
    return reply.send({ success: true, message: 'Verification code sent' });
  });

  /** POST /auth/verify — Verify code and get access token */
  app.post('/auth/verify', async (request, reply) => {
    const body = verifyCodeSchema.parse(request.body);
    const result = await authService.verifyCode(body.phone, body.code);

    // Sign JWT
    const accessToken = app.jwt.sign(
      { id: result.user.id, phone: result.user.phone, role: result.user.role },
    );

    return reply.send({
      success: true,
      accessToken,
      user: result.user,
    });
  });

  /** GET /auth/me — Get current user profile */
  app.get('/auth/me', { onRequest: [app.authenticate] }, async (request) => {
    const user = await app.prisma.user.findUnique({
      where: { id: request.user.id },
      select: {
        id: true,
        phone: true,
        nickname: true,
        role: true,
        verificationLevel: true,
        luminanceScore: true,
        isHelper: true,
        communityCode: true,
        createdAt: true,
      },
    });
    return { success: true, user };
  });
}
