import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

const paginationSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
});

export async function adminRoutes(app: FastifyInstance) {
  // ── Admin Auth (password-based, unauthenticated) ────────────────────────
  // This route is on the parent scope — NO auth hooks apply
  app.post('/admin/login', async (request, reply) => {
    const { phone, password } = z.object({
      phone: z.string(),
      password: z.string(),
    }).parse(request.body);

    const { verify } = await import('argon2');
    const user = await app.prisma.user.findUnique({ where: { phone } });
    if (!user || !user.passwordHash || user.role === 'USER') {
      return reply.status(401).send({ success: false, error: 'Invalid credentials' });
    }

    const valid = await verify(user.passwordHash, password);
    if (!valid) {
      return reply.status(401).send({ success: false, error: 'Invalid credentials' });
    }

    const accessToken = app.jwt.sign({ id: user.id, phone: user.phone, role: user.role });
    return { success: true, accessToken, user: { id: user.id, phone: user.phone, nickname: user.nickname, role: user.role } };
  });

  // ── Protected admin routes (require auth + admin/auditor role) ──────────
  app.register(async (s) => {
    s.addHook('onRequest', app.authenticate);
    s.addHook('onRequest', async (request, reply) => {
      if (request.user.role !== 'ADMIN' && request.user.role !== 'AUDITOR') {
        return reply.status(403).send({ success: false, error: 'Admin access required' });
      }
    });

    // ── Dashboard Stats ───────────────────────────────────────────────────

    s.get('/admin/stats', async () => {
      const [userCount, helperCount, requestCount, activeRequests, complaintCount] = await Promise.all([
        app.prisma.user.count(),
        app.prisma.user.count({ where: { isHelper: true } }),
        app.prisma.helpRequest.count(),
        app.prisma.helpRequest.count({ where: { status: { in: ['PENDING', 'ACCEPTED', 'IN_PROGRESS'] } } }),
        app.prisma.complaint.count({ where: { status: 'PENDING' } }),
      ]);

      const byType = await app.prisma.helpRequest.groupBy({ by: ['type'], _count: true });
      const byStatus = await app.prisma.helpRequest.groupBy({ by: ['status'], _count: true });

      return {
        success: true,
        stats: {
          users: { total: userCount, helpers: helperCount },
          requests: {
            total: requestCount,
            active: activeRequests,
            byType: Object.fromEntries(byType.map(r => [r.type, r._count])),
            byStatus: Object.fromEntries(byStatus.map(r => [r.status, r._count])),
          },
          complaints: { pending: complaintCount },
        },
      };
    });

    // ── User Management ───────────────────────────────────────────────────

    s.get('/admin/users', async (request) => {
      const query = request.query as Record<string, string>;
      const { page, limit } = paginationSchema.parse(query);
      const search = query.search;
      const role = query.role;

      const where: Record<string, unknown> = {};
      if (search) {
        where.OR = [
          { phone: { contains: search } },
          { nickname: { contains: search } },
        ];
      }
      if (role) where.role = role;

      const [users, total] = await Promise.all([
        app.prisma.user.findMany({
          where,
          select: {
            id: true, phone: true, nickname: true, role: true,
            verificationLevel: true, luminanceScore: true, isHelper: true,
            communityCode: true, createdAt: true, updatedAt: true,
          },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        app.prisma.user.count({ where }),
      ]);

      return { success: true, users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
    });

    s.get('/admin/users/:id', async (request) => {
      const { id } = request.params as { id: string };
      const user = await app.prisma.user.findUnique({
        where: { id },
        include: {
          emergencyContacts: true,
          helpRequestsMade: { orderBy: { createdAt: 'desc' }, take: 10 },
          helpRequestsAccepted: { orderBy: { createdAt: 'desc' }, take: 10 },
          complaints: { orderBy: { createdAt: 'desc' }, take: 10 },
          complaintsReceived: { orderBy: { createdAt: 'desc' }, take: 10 },
        },
      });
      if (!user) return { success: false, error: 'User not found' };
      const { passwordHash: _, ...safeUser } = user;
      return { success: true, user: safeUser };
    });

    s.patch('/admin/users/:id', async (request) => {
      const { id } = request.params as { id: string };
      const body = z.object({
        role: z.enum(['USER', 'ADMIN', 'AUDITOR']).optional(),
        verificationLevel: z.enum(['BASIC', 'VERIFIED', 'GUARANTEED']).optional(),
        luminanceScore: z.number().optional(),
      }).parse(request.body);

      const user = await app.prisma.user.update({
        where: { id },
        data: body,
        select: { id: true, phone: true, nickname: true, role: true, verificationLevel: true, luminanceScore: true },
      });

      await app.prisma.auditLog.create({
        data: { actorId: request.user.id, action: 'user.update', target: `user:${id}`, metadata: body },
      });

      return { success: true, user };
    });

    s.post('/admin/users/:id/ban', async (request) => {
      const { id } = request.params as { id: string };
      const { reason } = z.object({ reason: z.string() }).parse(request.body);

      await app.prisma.user.update({
        where: { id },
        data: { bannedAt: new Date(), bannedReason: reason, isHelper: false },
      });

      await app.prisma.auditLog.create({
        data: { actorId: request.user.id, action: 'user.ban', target: `user:${id}`, metadata: { reason } },
      });

      return { success: true };
    });

    s.post('/admin/users/:id/unban', async (request) => {
      const { id } = request.params as { id: string };

      await app.prisma.user.update({
        where: { id },
        data: { bannedAt: null, bannedReason: null },
      });

      await app.prisma.auditLog.create({
        data: { actorId: request.user.id, action: 'user.unban', target: `user:${id}`, metadata: {} },
      });

      return { success: true };
    });

    // ── Help Request Management ───────────────────────────────────────────

    s.get('/admin/requests', async (request) => {
      const query = request.query as Record<string, string>;
      const { page, limit } = paginationSchema.parse(query);
      const type = query.type;
      const status = query.status;

      const where: Record<string, unknown> = {};
      if (type) where.type = type;
      if (status) where.status = status;

      const [requests, total] = await Promise.all([
        app.prisma.helpRequest.findMany({
          where,
          include: {
            requester: { select: { id: true, nickname: true, phone: true } },
            helper: { select: { id: true, nickname: true, phone: true } },
            _count: { select: { complaints: true, evidenceRecords: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        app.prisma.helpRequest.count({ where }),
      ]);

      return { success: true, requests, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
    });

    s.get('/admin/requests/:id', async (request) => {
      const { id } = request.params as { id: string };
      const req = await app.prisma.helpRequest.findUnique({
        where: { id },
        include: {
          requester: { select: { id: true, nickname: true, phone: true, verificationLevel: true } },
          helper: { select: { id: true, nickname: true, phone: true, verificationLevel: true } },
          timelineEvents: { orderBy: { createdAt: 'asc' } },
          evidenceRecords: {
            select: { id: true, type: true, sha256Hash: true, retainUntil: true, createdAt: true },
          },
          complaints: true,
        },
      });
      if (!req) return { success: false, error: 'Request not found' };
      return { success: true, request: req };
    });

    // ── Complaint Management ──────────────────────────────────────────────

    s.get('/admin/complaints', async (request) => {
      const query = request.query as Record<string, string>;
      const { page, limit } = paginationSchema.parse(query);
      const status = query.status;

      const where: Record<string, unknown> = {};
      if (status) where.status = status;

      const [complaints, total] = await Promise.all([
        app.prisma.complaint.findMany({
          where,
          include: {
            complainant: { select: { id: true, nickname: true, phone: true } },
            respondent: { select: { id: true, nickname: true, phone: true } },
            request: { select: { id: true, type: true, status: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        app.prisma.complaint.count({ where }),
      ]);

      return { success: true, complaints, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
    });

    s.patch('/admin/complaints/:id', async (request) => {
      const { id } = request.params as { id: string };
      const body = z.object({
        status: z.enum(['REVIEWING', 'RESOLVED', 'DISMISSED']),
        resolution: z.string().optional(),
      }).parse(request.body);

      const complaint = await app.prisma.complaint.update({
        where: { id },
        data: {
          ...body,
          resolvedAt: body.status === 'RESOLVED' || body.status === 'DISMISSED' ? new Date() : undefined,
        },
      });

      if (body.status === 'RESOLVED') {
        await app.prisma.user.update({
          where: { id: complaint.respondentId },
          data: { luminanceScore: { decrement: 50 } },
        });
      }

      await app.prisma.auditLog.create({
        data: { actorId: request.user.id, action: 'complaint.resolve', target: `complaint:${id}`, metadata: body },
      });

      return { success: true, complaint };
    });

    // ── Audit Log ─────────────────────────────────────────────────────────

    s.get('/admin/audit-log', async (request) => {
      const query = request.query as Record<string, string>;
      const { page, limit } = paginationSchema.parse(query);
      const action = query.action;

      const where: Record<string, unknown> = {};
      if (action) where.action = { contains: action };

      const [logs, total] = await Promise.all([
        app.prisma.auditLog.findMany({
          where,
          include: { actor: { select: { id: true, nickname: true, phone: true } } },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        app.prisma.auditLog.count({ where }),
      ]);

      return { success: true, logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
    });

    // ── Community Code Management ─────────────────────────────────────────

    s.get('/admin/communities', async () => {
      const communities = await app.prisma.communityCode.findMany({ orderBy: { createdAt: 'desc' } });

      const memberCounts = await app.prisma.user.groupBy({
        by: ['communityCode'],
        _count: true,
        where: { communityCode: { not: null } },
      });
      const countMap = Object.fromEntries(memberCounts.map(m => [m.communityCode, m._count]));

      return {
        success: true,
        communities: communities.map(c => ({ ...c, memberCount: countMap[c.code] || 0 })),
      };
    });

    s.post('/admin/communities', async (request) => {
      const body = z.object({
        code: z.string().min(3).max(20),
        name: z.string().min(1),
        description: z.string().optional(),
        maxMembers: z.number().optional(),
      }).parse(request.body);

      const community = await app.prisma.communityCode.create({ data: body });

      await app.prisma.auditLog.create({
        data: { actorId: request.user.id, action: 'community.create', target: `community:${community.id}`, metadata: { code: body.code, name: body.name } },
      });

      return { success: true, community };
    });

    s.patch('/admin/communities/:id', async (request) => {
      const { id } = request.params as { id: string };
      const body = z.object({
        name: z.string().optional(),
        description: z.string().optional(),
        isActive: z.boolean().optional(),
        maxMembers: z.number().optional(),
      }).parse(request.body);

      const community = await app.prisma.communityCode.update({ where: { id }, data: body });
      return { success: true, community };
    });
  });
}
