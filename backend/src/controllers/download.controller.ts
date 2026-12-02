import { Request, Response } from "express";
import { createHash } from "node:crypto";
import prisma from "../lib/prisma";
import { generateDownloadUrl, deleteFileFromS3 } from "../services/s3Service";
import { recordFailedAttempt, getPenaltyRecord, MAX_ATTEMPTS } from "../middleware/enforceDownloadSecurity";

export async function processDownload(req: Request, res: Response) {
  try {
    const token = req.params.token as string;
    const { password } = req.body;
    const file = await prisma.file.findUnique({ where: { token } });

    if (!file || file.isDeleted) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "File not found" } });
    }

    if (new Date() > file.expiresAt) {
      // Purge from S3 immediately upon expired access attempt
      if (!file.isDeleted && file.storedName) {
        deleteFileFromS3(file.storedName).catch(() => undefined);
        await prisma.file.update({
          where: { id: file.id },
          data: { isDeleted: true },
        }).catch(() => undefined);
      }
      return res.status(410).json({ success: false, error: { code: "EXPIRED", message: "This link has expired" } });
    }

    // Check download limit before generating URL
    if (file.maxDownloads !== null && file.downloadCount >= file.maxDownloads) {
      return res.status(410).json({ success: false, error: { code: "MAX_DOWNLOADS", message: "Download limit reached" } });
    }

    if (file.isEncrypted) {
      if (!password) {
        return res.status(400).json({ success: false, error: { code: "PASSWORD_REQUIRED", message: "Password required" } });
      }

      const providedHash = createHash("sha256").update(password).digest("hex");
      if (file.passwordHash && providedHash !== file.passwordHash) {
        const userId = req.ip || "unknown";
        recordFailedAttempt(userId);
        const record = getPenaltyRecord(userId);
        const attemptsLeft = Math.max(0, MAX_ATTEMPTS - record.attempts);

        await prisma.activityLog.create({
          data: {
            fileId: file.id,
            ipAddress: req.ip || "unknown",
            userAgent: req.headers["user-agent"] || "unknown",
            success: false,
            failureReason: "INVALID_PASSWORD",
          },
        });

        if (record.lockedUntil) {
          return res.status(429).json({
            success: false,
            error: {
              code: "TOO_MANY_ATTEMPTS",
              message: "Locked for 10 minutes.",
              lockedUntil: record.lockedUntil,
              retryAfterSeconds: Math.ceil((record.lockedUntil - Date.now()) / 1000),
              attemptsLeft: 0,
            },
          });
        }
        return res.status(403).json({
          success: false,
          error: {
            code: "INVALID_PASSWORD",
            message: "Incorrect password",
            attemptsLeft,
            maxAttempts: MAX_ATTEMPTS,
          },
        });
      } else if (!file.passwordHash) {
        // Backfill passwordHash for legacy/vault files so future checks match
        await prisma.file.update({
          where: { id: file.id },
          data: { passwordHash: providedHash },
        }).catch(() => undefined);
      }
    }

    const downloadUrl = await generateDownloadUrl(file.storedName, file.originalName);

    res.json({
      success: true,
      data: {
        downloadUrl,
        originalName: file.originalName,
        mimeType: file.mimeType,
        isEncrypted: file.isEncrypted,
        iv: file.iv,
        salt: file.salt,
        sizeBytes: file.sizeBytes,
      },
    });
  } catch (err) {
    console.error("Download error:", err);
    res.status(500).json({ success: false, error: { code: "SERVER_ERROR", message: "Failed to process download" } });
  }
}

export async function confirmDownload(req: Request, res: Response) {
  try {
    const token = req.params.token as string;
    const file = await prisma.file.findUnique({ where: { token } });

    if (!file || file.isDeleted) {
      return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "File not found" } });
    }

    // Increment count only when download successfully finished on the client
    const updated = await prisma.file.update({
      where: { id: file.id },
      data: { downloadCount: { increment: 1 } },
    });

    await prisma.activityLog.create({
      data: {
        fileId: file.id,
        ipAddress: req.ip || null,
        userAgent: req.headers["user-agent"] || null,
        success: true,
        failureReason: null,
      },
    });

    // If maxDownloads was set and has now been reached, log it
    if (updated.maxDownloads !== null && updated.downloadCount >= updated.maxDownloads) {
      console.log(`[Download] File ${file.token} reached maximum downloads (${updated.downloadCount}/${updated.maxDownloads})`);
    }

    res.json({ success: true, message: "Download count incremented" });
  } catch (err) {
    console.error("Confirm download error:", err);
    res.status(500).json({ success: false, error: { code: "SERVER_ERROR", message: "Failed to confirm download" } });
  }
}
