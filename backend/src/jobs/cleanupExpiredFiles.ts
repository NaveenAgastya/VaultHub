import dotenv from "dotenv";
dotenv.config();

import prisma from "../lib/prisma";
import { deleteFileFromS3 } from "../services/s3Service";

/**
 * Cleanup job for expired VaultHub files.
 * Deletes objects from AWS S3 and marks them as deleted in PostgreSQL.
 */
export async function runCleanupJob(): Promise<{ totalDeleted: number; totalFailed: number }> {
  console.log("[CLEANUP] 🚀 Starting expired files cleanup job...");
  let totalDeleted = 0;
  let totalFailed = 0;
  let hasMore = true;
  const now = new Date();

  try {
    while (hasMore) {
      // Fetch batch of up to 100 expired files
      const expiredFiles = await prisma.file.findMany({
        where: {
          expiresAt: { lt: now },
          isDeleted: false,
        },
        take: 100,
        select: { id: true, storedName: true, originalName: true, expiresAt: true },
      });

      if (expiredFiles.length === 0) {
        hasMore = false;
        break;
      }

      console.log(`[CLEANUP] 📦 Processing batch of ${expiredFiles.length} expired files...`);

      for (const file of expiredFiles) {
        if (!file.storedName) {
          // Corrupt record with no S3 key: mark deleted in DB
          await prisma.file.update({
            where: { id: file.id },
            data: { isDeleted: true },
          }).catch(() => undefined);
          continue;
        }

        try {
          // 1. Delete object from S3
          const deleted = await deleteFileFromS3(file.storedName);

          // 2. Mark as deleted in DB
          if (deleted) {
            await prisma.file.update({
              where: { id: file.id },
              data: { isDeleted: true },
            });
            totalDeleted++;
            console.log(`[CLEANUP] ✅ Purged expired file: ${file.originalName} (${file.storedName})`);
          } else {
            totalFailed++;
            console.error(`[CLEANUP] ⚠️ Failed S3 deletion for: ${file.originalName} (${file.storedName})`);
          }
        } catch (error: any) {
          totalFailed++;
          console.error(`[CLEANUP ERROR] Failed file ${file.storedName}:`, error?.message || error);
        }
      }
    }

    console.log(`[CLEANUP] 🎉 Completed. Purged from S3: ${totalDeleted}, Failed: ${totalFailed}`);
  } catch (criticalError: any) {
    console.error("[CLEANUP] 💥 Critical error during cleanup:", criticalError?.message || criticalError);
  }

  return { totalDeleted, totalFailed };
}

// Support direct CLI invocation (e.g., node / ts-node / GitHub Actions / cron runner)
if (require.main === module) {
  runCleanupJob()
    .then((stats) => {
      console.log("[CLEANUP CLI] Done:", stats);
      process.exit(stats.totalFailed > 0 ? 1 : 0);
    })
    .catch((err) => {
      console.error("[CLEANUP CLI] Fatal error:", err);
      process.exit(1);
    });
}
