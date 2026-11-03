import { Response } from "express";
import prisma from "../lib/prisma";
import { AuthenticatedRequest } from "../middleware/auth";
import { deleteFileFromS3 } from "../services/s3Service";

export async function getUserProfile(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
      }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "User not found" }
      });
    }

    const files = await prisma.file.findMany({
      where: {
        uploaderId: userId,
        isDeleted: false,
      },
      orderBy: { createdAt: "desc" },
      include: {
        group: {
          select: { id: true, name: true }
        }
      }
    });

    const totalFiles = files.length;
    const totalBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);
    const totalDownloads = files.reduce((sum, f) => sum + f.downloadCount, 0);

    const groupCount = await prisma.groupMember.count({
      where: { userId }
    });

    return res.json({
      success: true,
      data: {
        user,
        stats: {
          totalFiles,
          totalBytes,
          totalDownloads,
          groupCount,
        },
        files: files.map((f) => ({
          id: f.id,
          token: f.token,
          originalName: f.originalName,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          isEncrypted: f.isEncrypted,
          status: f.status,
          downloadCount: f.downloadCount,
          maxDownloads: f.maxDownloads,
          expiresAt: f.expiresAt,
          createdAt: f.createdAt,
          group: f.group,
          shamirK: f.shamirK,
          shamirN: f.shamirN,
          shareUrl: `${process.env.FRONTEND_URL || "http://localhost:5173"}/file/${f.token}`,
        }))
      }
    });
  } catch (error) {
    console.error("[UserController] getUserProfile error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "PROFILE_ERROR", message: "Failed to load user profile." }
    });
  }
}

export async function deleteUserFile(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const token = String(req.params.token);

    const file = await prisma.file.findUnique({
      where: { token }
    });

    if (!file) {
      return res.status(404).json({
        success: false,
        error: { code: "FILE_NOT_FOUND", message: "File not found." }
      });
    }

    if (file.uploaderId !== userId) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You can only delete files you uploaded." }
      });
    }

    // Delete the file from AWS S3
    if (file.storedName) {
      await deleteFileFromS3(file.storedName).catch((err) => {
        console.error(`[UserController] Failed to delete S3 file ${file.storedName}:`, err);
      });
    }

    // Mark as deleted in PostgreSQL
    await prisma.file.update({
      where: { id: file.id },
      data: { isDeleted: true }
    });

    return res.json({
      success: true,
      message: "File removed successfully from S3 and database."
    });
  } catch (error) {
    console.error("[UserController] deleteUserFile error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "DELETE_FAILED", message: "Failed to delete file." }
    });
  }
}
