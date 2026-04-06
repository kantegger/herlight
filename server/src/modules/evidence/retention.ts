import { PrismaClient } from '@prisma/client';
import { providers } from '../../providers/index.js';

/**
 * Evidence Retention Cleanup Job
 *
 * Deletes evidence records that have exceeded their retention period.
 * Skips records involved in active complaints.
 * Should be run periodically (e.g., daily via cron).
 */
export class RetentionCleanupJob {
  constructor(private prisma: PrismaClient) {}

  async run(): Promise<{ deleted: number; skipped: number; errors: number }> {
    let deleted = 0;
    let skipped = 0;
    let errors = 0;

    // Find expired evidence records that haven't been deleted yet
    const expiredRecords = await this.prisma.evidenceRecord.findMany({
      where: {
        retainUntil: { lt: new Date() },
        deletedAt: null,
      },
      include: {
        request: {
          select: {
            complaints: { where: { status: { in: ['PENDING', 'REVIEWING'] } } },
          },
        },
      },
      take: 100, // Process in batches
    });

    console.log(`[Retention] Found ${expiredRecords.length} expired evidence records`);

    for (const record of expiredRecords) {
      // Skip if there are active complaints on this request
      if (record.request.complaints.length > 0) {
        skipped++;
        console.log(`[Retention] Skipping evidence ${record.id} — active complaint on request ${record.requestId}`);
        continue;
      }

      try {
        // Delete file from object storage if applicable
        if (record.storageKey) {
          try {
            const storage = await providers.storage();
            await storage.delete(record.storageKey);
          } catch (e) {
            console.error(`[Retention] Failed to delete storage key ${record.storageKey}:`, e);
            // Continue with DB cleanup even if storage delete fails
          }
        }

        // Soft delete: clear encrypted data and mark as deleted
        await this.prisma.evidenceRecord.update({
          where: { id: record.id },
          data: {
            encryptedData: null,
            storageKey: null,
            deletedAt: new Date(),
          },
        });

        deleted++;
      } catch (e) {
        errors++;
        console.error(`[Retention] Error processing evidence ${record.id}:`, e);
      }
    }

    console.log(`[Retention] Completed: ${deleted} deleted, ${skipped} skipped (active complaints), ${errors} errors`);
    return { deleted, skipped, errors };
  }
}

/**
 * Start a periodic retention cleanup.
 * Runs every interval (default: 24 hours).
 */
export function startRetentionScheduler(prisma: PrismaClient, intervalMs = 24 * 60 * 60 * 1000): NodeJS.Timeout {
  const job = new RetentionCleanupJob(prisma);

  // Run once on startup (delayed by 1 minute to let server fully start)
  setTimeout(() => job.run(), 60_000);

  // Then run on interval
  return setInterval(() => job.run(), intervalMs);
}
