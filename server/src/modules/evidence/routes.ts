import type { FastifyInstance } from 'fastify';
import { EvidenceService } from './service.js';

export async function evidenceRoutes(app: FastifyInstance) {
  const service = new EvidenceService(app.prisma);

  // All evidence routes require admin auth
  app.addHook('onRequest', app.authenticate);
  app.addHook('onRequest', async (request, reply) => {
    if (request.user.role !== 'ADMIN' && request.user.role !== 'AUDITOR') {
      return reply.status(403).send({ success: false, error: 'Admin access required' });
    }
  });

  /**
   * POST /evidence/:id/decrypt — Decrypt evidence record
   *
   * This action is audit-logged. In production, operators should implement
   * dual-authorization (two admins required) before allowing decryption.
   */
  app.post('/evidence/:id/decrypt', async (request) => {
    const { id } = request.params as { id: string };
    const result = await service.decryptEvidence(id, request.user.id);
    return { success: true, evidence: result };
  });

  /** GET /evidence/stats — Evidence retention statistics */
  app.get('/evidence/stats', async () => {
    const [total, expired, byType] = await Promise.all([
      app.prisma.evidenceRecord.count({ where: { deletedAt: null } }),
      app.prisma.evidenceRecord.count({ where: { retainUntil: { lt: new Date() }, deletedAt: null } }),
      app.prisma.evidenceRecord.groupBy({
        by: ['type'],
        _count: true,
        where: { deletedAt: null },
      }),
    ]);

    return {
      success: true,
      stats: {
        total,
        pendingCleanup: expired,
        byType: Object.fromEntries(byType.map(r => [r.type, r._count])),
      },
    };
  });

  /** POST /evidence/cleanup — Trigger manual retention cleanup */
  app.post('/evidence/cleanup', async (request) => {
    const { RetentionCleanupJob } = await import('./retention.js');
    const job = new RetentionCleanupJob(app.prisma);
    const result = await job.run();

    await app.prisma.auditLog.create({
      data: {
        actorId: request.user.id,
        action: 'evidence.manual_cleanup',
        target: 'evidence:all',
        metadata: result,
      },
    });

    return { success: true, result };
  });
}
