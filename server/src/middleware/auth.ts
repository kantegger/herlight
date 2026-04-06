import type { FastifyRequest, FastifyReply } from 'fastify';

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();

    // Check ban status — reject requests from suspended accounts
    const user = await request.server.prisma.user.findUnique({
      where: { id: request.user.id },
      select: { bannedAt: true },
    });
    if (user?.bannedAt) {
      return reply.status(403).send({ success: false, error: 'Account has been suspended' });
    }
  } catch {
    reply.status(401).send({ success: false, error: 'Unauthorized' });
  }
}
