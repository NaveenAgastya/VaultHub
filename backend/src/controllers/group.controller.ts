import { Response } from "express";
import crypto from "crypto";
import prisma from "../lib/prisma";
import { AuthenticatedRequest } from "../middleware/auth";
import { splitSecret, combineShares, parseShareString, formatShareString, ShamirShare } from "../lib/shamir";
import { generateDownloadUrl } from "../services/s3Service";

function generateGroupCode(): string {
  return "VH-" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

export async function listUserGroups(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;

    const memberships = await prisma.groupMember.findMany({
      where: { userId },
      include: {
        group: {
          include: {
            owner: {
              select: { id: true, name: true, email: true }
            },
            _count: {
              select: {
                groupMembers: true,
                files: true,
              }
            }
          }
        }
      },
      orderBy: { joinedAt: "desc" }
    });

    const groups = memberships.map((m) => ({
      ...m.group,
      myRole: m.role,
      joinedAt: m.joinedAt,
      memberCount: m.group._count.groupMembers,
      fileCount: m.group._count.files,
    }));

    return res.json({
      success: true,
      data: { groups }
    });
  } catch (error) {
    console.error("[GroupController] listUserGroups error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "FETCH_GROUPS_FAILED", message: "Failed to load groups." }
    });
  }
}

export async function createGroup(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const { name, description, thresholdK, totalMembersN } = req.body;

    if (!name || String(name).trim() === "") {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_NAME", message: "Group name is required." }
      });
    }

    let code = generateGroupCode();
    // ensure code uniqueness
    let attempts = 0;
    while (attempts < 5) {
      const existing = await prisma.group.findUnique({ where: { code } });
      if (!existing) break;
      code = generateGroupCode();
      attempts++;
    }

    const group = await prisma.group.create({
      data: {
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        code,
        thresholdK: Number(thresholdK) || 2,
        totalMembersN: Number(totalMembersN) || 3,
        ownerId: userId,
        groupMembers: {
          create: {
            userId,
            role: "owner"
          }
        }
      },
      include: {
        owner: {
          select: { id: true, name: true, email: true }
        },
        groupMembers: {
          include: {
            user: {
              select: { id: true, name: true, email: true }
            }
          }
        }
      }
    });

    return res.status(201).json({
      success: true,
      data: { group }
    });
  } catch (error) {
    console.error("[GroupController] createGroup error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "CREATE_GROUP_FAILED", message: "Failed to create group." }
    });
  }
}

export async function joinGroup(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const { code } = req.body;

    if (!code || String(code).trim() === "") {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_CODE", message: "Invite code is required." }
      });
    }

    const formattedCode = String(code).trim().toUpperCase();
    const group = await prisma.group.findUnique({
      where: { code: formattedCode }
    });

    if (!group) {
      return res.status(404).json({
        success: false,
        error: { code: "GROUP_NOT_FOUND", message: "No group found with that invite code." }
      });
    }

    const existingMember = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: group.id,
          userId,
        }
      }
    });

    if (existingMember) {
      return res.status(400).json({
        success: false,
        error: { code: "ALREADY_MEMBER", message: "You are already a member of this group." }
      });
    }

    await prisma.groupMember.create({
      data: {
        groupId: group.id,
        userId,
        role: "member"
      }
    });

    return res.json({
      success: true,
      data: { group }
    });
  } catch (error) {
    console.error("[GroupController] joinGroup error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "JOIN_GROUP_FAILED", message: "Failed to join group." }
    });
  }
}

export async function getGroupDetails(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const groupId = String(req.params.groupId);

    // Verify user is a member
    const membership = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId,
          userId,
        }
      }
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        error: { code: "NOT_A_MEMBER", message: "You do not have access to this group." }
      });
    }

    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: {
        owner: {
          select: { id: true, name: true, email: true }
        },
        groupMembers: {
          include: {
            user: {
              select: { id: true, name: true, email: true }
            }
          },
          orderBy: { joinedAt: "asc" }
        },
        files: {
          where: { isDeleted: false },
          include: {
            user: {
              select: { id: true, name: true, email: true }
            },
            fileShards: {
              select: {
                id: true,
                userId: true,
                shareX: true,
                isContributed: true,
              }
            }
          },
          orderBy: { createdAt: "desc" }
        }
      }
    });

    if (!group) {
      return res.status(404).json({
        success: false,
        error: { code: "GROUP_NOT_FOUND", message: "Group not found." }
      });
    }

    return res.json({
      success: true,
      data: {
        group,
        myRole: membership.role
      }
    });
  } catch (error) {
    console.error("[GroupController] getGroupDetails error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "GET_GROUP_FAILED", message: "Failed to load group details." }
    });
  }
}

export async function shareFileToGroup(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const groupId = String(req.params.groupId);
    const { fileToken } = req.body;

    if (!fileToken) {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_INPUT", message: "File token is required." }
      });
    }

    const membership = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId,
          userId,
        }
      }
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You are not a member of this group." }
      });
    }

    let cleanToken = String(fileToken).trim();
    if (cleanToken.includes("/file/")) {
      const match = cleanToken.match(/\/file\/([a-zA-Z0-9_-]+)/);
      if (match) {
        cleanToken = match[1];
      }
    }

    const file = await prisma.file.findFirst({
      where: {
        OR: [
          { token: cleanToken },
          { id: cleanToken }
        ]
      }
    });

    if (!file) {
      return res.status(404).json({
        success: false,
        error: { code: "FILE_NOT_FOUND", message: "File not found." }
      });
    }

    await prisma.file.update({
      where: { id: file.id },
      data: {
        groupId,
        uploaderId: file.uploaderId || userId
      }
    });

    return res.json({
      success: true,
      message: "File successfully added to the group!"
    });
  } catch (error) {
    console.error("[GroupController] shareFileToGroup error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "SHARE_FILE_FAILED", message: "Failed to share file to group." }
    });
  }
}

export async function leaveGroup(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const groupId = String(req.params.groupId);

    const group = await prisma.group.findUnique({
      where: { id: groupId }
    });

    if (!group) {
      return res.status(404).json({
        success: false,
        error: { code: "GROUP_NOT_FOUND", message: "Group not found." }
      });
    }

    if (group.ownerId === userId) {
      // Owner deleting group
      await prisma.group.delete({ where: { id: groupId } });
      return res.json({
        success: true,
        message: "Group deleted successfully."
      });
    }

    // Regular member leaving
    await prisma.groupMember.delete({
      where: {
        groupId_userId: {
          groupId,
          userId,
        }
      }
    });

    return res.json({
      success: true,
      message: "You have left the group."
    });
  } catch (error) {
    console.error("[GroupController] leaveGroup error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "LEAVE_GROUP_FAILED", message: "Failed to leave group." }
    });
  }
}

export async function updateGroupThreshold(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const groupId = String(req.params.groupId);
    const { thresholdK, totalMembersN } = req.body;

    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: {
        _count: { select: { groupMembers: true } }
      }
    });

    if (!group) {
      return res.status(404).json({
        success: false,
        error: { code: "GROUP_NOT_FOUND", message: "Group not found." }
      });
    }

    if (group.ownerId !== userId) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Only the group owner can modify threshold settings." }
      });
    }

    const memberCount = group._count.groupMembers;
    const k = Math.max(2, Math.min(Number(thresholdK) || 2, memberCount));
    const n = Math.max(k, Math.min(Number(totalMembersN) || memberCount, memberCount));

    const updated = await prisma.group.update({
      where: { id: groupId },
      data: {
        thresholdK: k,
        totalMembersN: n
      }
    });

    return res.json({
      success: true,
      data: { group: updated }
    });
  } catch (error) {
    console.error("[GroupController] updateGroupThreshold error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "UPDATE_THRESHOLD_FAILED", message: "Failed to update group threshold." }
    });
  }
}

export async function getFileShards(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const groupId = String(req.params.groupId);
    const fileId = String(req.params.fileId);

    // Verify membership
    const membership = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: { groupId, userId }
      }
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You are not a member of this group." }
      });
    }

    const file = await prisma.file.findFirst({
      where: {
        groupId,
        OR: [
          { id: fileId },
          { token: fileId }
        ]
      },
      include: {
        group: true,
        fileShards: {
          include: {
            user: { select: { id: true, name: true, email: true } }
          }
        }
      }
    });

    if (!file) {
      return res.status(404).json({
        success: false,
        error: { code: "FILE_NOT_FOUND", message: "File not found in this group." }
      });
    }

    const thresholdK = file.shamirK || file.group?.thresholdK || 2;
    const totalMembersN = file.shamirN || file.group?.totalMembersN || file.fileShards.length;

    // Caller's own shard
    const myShardRecord = file.fileShards.find((s) => s.userId === userId);
    const myShard = myShardRecord
      ? {
          id: myShardRecord.id,
          shareX: myShardRecord.shareX,
          shareY: myShardRecord.shareY,
          isContributed: myShardRecord.isContributed,
          formatted: formatShareString(file.token, { x: myShardRecord.shareX, y: myShardRecord.shareY })
        }
      : null;

    // List of shards visible to caller
    const shards = file.fileShards.map((s) => {
      const isMine = s.userId === userId;
      const isContributed = s.isContributed;
      return {
        id: s.id,
        userId: s.userId,
        userName: s.user?.name || s.user?.email || "Unknown Member",
        userEmail: s.user?.email,
        shareX: s.shareX,
        isContributed: s.isContributed,
        // Only disclose shareY if user is the owner of this share or if it has been contributed to the pool
        shareY: isMine || isContributed ? s.shareY : undefined,
        formatted: isMine || isContributed ? formatShareString(file.token, { x: s.shareX, y: s.shareY }) : undefined
      };
    });

    const contributedShards = file.fileShards.filter((s) => s.isContributed);
    const availableSet = new Set<number>();
    if (myShard) availableSet.add(myShard.shareX);
    for (const c of contributedShards) availableSet.add(c.shareX);

    return res.json({
      success: true,
      data: {
        fileId: file.id,
        fileToken: file.token,
        fileName: file.originalName,
        thresholdK,
        totalMembersN,
        myShard,
        shards,
        availableSharesCount: availableSet.size,
        canReconstruct: availableSet.size >= thresholdK
      }
    });
  } catch (error) {
    console.error("[GroupController] getFileShards error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "GET_SHARDS_FAILED", message: "Failed to fetch file shards." }
    });
  }
}

export async function initializeFileShards(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const groupId = String(req.params.groupId);
    const fileId = String(req.params.fileId);
    const { password, thresholdK, shares } = req.body;

    const membership = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: { groupId, userId }
      }
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You are not a member of this group." }
      });
    }

    let file = await prisma.file.findFirst({
      where: {
        groupId,
        OR: [
          { id: fileId },
          { token: fileId }
        ]
      }
    });

    if (!file) {
      // Check if file belongs to user (by id or token) and link it to this group
      file = await prisma.file.findFirst({
        where: {
          OR: [
            { id: fileId, uploaderId: userId },
            { token: fileId, uploaderId: userId }
          ]
        }
      });
      if (file) {
        await prisma.file.update({
          where: { id: file.id },
          data: { groupId }
        });
      }
    }

    if (!file) {
      return res.status(404).json({
        success: false,
        error: { code: "FILE_NOT_FOUND", message: "File not found in this group." }
      });
    }

    const groupMembers = await prisma.groupMember.findMany({
      where: { groupId },
      orderBy: { joinedAt: "asc" }
    });

    if (groupMembers.length < 2) {
      return res.status(400).json({
        success: false,
        error: { code: "NOT_ENOUGH_MEMBERS", message: "Need at least 2 members in the group to setup Shamir's Secret Sharing." }
      });
    }

    const totalMembersN = groupMembers.length;
    const k = Math.min(Math.max(2, Number(thresholdK) || 2), totalMembersN);

    // If password provided, compute SSS shares automatically on server
    if (password && typeof password === "string") {
      const generatedShares = splitSecret(password, totalMembersN, k);

      // Clean existing shards for this file
      await prisma.fileShard.deleteMany({ where: { fileId: file.id } });

      // Create shard for each group member
      await prisma.fileShard.createMany({
        data: groupMembers.map((member, idx) => ({
          fileId: file.id,
          userId: member.userId,
          shareX: generatedShares[idx].x,
          shareY: generatedShares[idx].y,
          isContributed: false
        }))
      });

      const passwordHash = crypto.createHash("sha256").update(password).digest("hex");

      await prisma.file.update({
        where: { id: file.id },
        data: {
          shamirK: k,
          shamirN: totalMembersN,
          isEncrypted: true,
          passwordHash: file.passwordHash || passwordHash
        }
      });

      return res.json({
        success: true,
        data: {
          fileId: file.id,
          fileToken: file.token,
          thresholdK: k,
          totalMembersN,
          shardsCount: generatedShares.length
        }
      });
    }

    // If client supplied shares array
    if (Array.isArray(shares) && shares.length >= k) {
      await prisma.fileShard.deleteMany({ where: { fileId: file.id } });

      await prisma.fileShard.createMany({
        data: shares.map((s: any) => ({
          fileId: file.id,
          userId: s.userId,
          shareX: Number(s.shareX),
          shareY: String(s.shareY),
          isContributed: Boolean(s.isContributed)
        }))
      });

      await prisma.file.update({
        where: { id: file.id },
        data: {
          shamirK: k,
          shamirN: shares.length,
          isEncrypted: true
        }
      });

      return res.json({
        success: true,
        data: {
          fileId: file.id,
          fileToken: file.token,
          thresholdK: k,
          totalMembersN: shares.length,
          shardsCount: shares.length
        }
      });
    }

    return res.status(400).json({
      success: false,
      error: { code: "INVALID_INPUT", message: "Either password or pre-computed shares must be provided." }
    });
  } catch (error) {
    console.error("[GroupController] initializeFileShards error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "INIT_SHARDS_FAILED", message: "Failed to initialize Shamir file shards." }
    });
  }
}

export async function contributeFileShard(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const groupId = String(req.params.groupId);
    const fileId = String(req.params.fileId);

    const membership = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: { groupId, userId }
      }
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You are not a member of this group." }
      });
    }

    const file = await prisma.file.findFirst({
      where: {
        groupId,
        OR: [
          { id: fileId },
          { token: fileId }
        ]
      }
    });

    if (!file) {
      return res.status(404).json({
        success: false,
        error: { code: "FILE_NOT_FOUND", message: "File not found in this group." }
      });
    }

    const shard = await prisma.fileShard.findUnique({
      where: {
        fileId_userId: { fileId: file.id, userId }
      }
    });

    if (!shard) {
      return res.status(404).json({
        success: false,
        error: { code: "SHARD_NOT_FOUND", message: "You do not hold a shard for this file." }
      });
    }

    const updated = await prisma.fileShard.update({
      where: { id: shard.id },
      data: { isContributed: !shard.isContributed }
    });

    return res.json({
      success: true,
      data: {
        isContributed: updated.isContributed,
        message: updated.isContributed
          ? "Your shard has been contributed to the group decryption pool!"
          : "Your shard has been retracted from the pool."
      }
    });
  } catch (error) {
    console.error("[GroupController] contributeFileShard error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "CONTRIBUTE_SHARD_FAILED", message: "Failed to update shard status." }
    });
  }
}

export async function reconstructFileKey(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user!.id;
    const groupId = String(req.params.groupId);
    const fileId = String(req.params.fileId);
    const { customShares, shareStrings } = req.body;

    const membership = await prisma.groupMember.findUnique({
      where: {
        groupId_userId: { groupId, userId }
      }
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You are not a member of this group." }
      });
    }

    const file = await prisma.file.findFirst({
      where: {
        groupId,
        OR: [
          { id: fileId },
          { token: fileId }
        ]
      },
      include: {
        group: true,
        fileShards: true
      }
    });

    if (!file) {
      return res.status(404).json({
        success: false,
        error: { code: "FILE_NOT_FOUND", message: "File not found in this group." }
      });
    }

    const thresholdK = file.shamirK || file.group?.thresholdK || 2;
    const shareMap = new Map<number, ShamirShare>();

    // 1. Add caller's own shard from DB
    const myShard = file.fileShards.find((s) => s.userId === userId);
    if (myShard) {
      shareMap.set(myShard.shareX, { x: myShard.shareX, y: myShard.shareY });
    }

    // 2. Add contributed shards from DB
    for (const shard of file.fileShards) {
      if (shard.isContributed) {
        shareMap.set(shard.shareX, { x: shard.shareX, y: shard.shareY });
      }
    }

    // 3. Add any custom shares provided in request body
    if (Array.isArray(customShares)) {
      for (const cs of customShares) {
        if (typeof cs.x === "number" && typeof cs.y === "string" && cs.y.length > 0) {
          shareMap.set(cs.x, { x: cs.x, y: cs.y });
        }
      }
    }

    // 4. Add any shareStrings provided in request body (e.g. "VH-SSS:1a2b:2:abcdef...")
    if (Array.isArray(shareStrings)) {
      for (const str of shareStrings) {
        if (typeof str === "string") {
          const parsed = parseShareString(str);
          if (parsed) {
            shareMap.set(parsed.x, { x: parsed.x, y: parsed.y });
          }
        }
      }
    }

    const gatheredShares = Array.from(shareMap.values());

    if (gatheredShares.length < thresholdK) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INSUFFICIENT_SHARES",
          message: `Insufficient shares to reconstruct key: need ${thresholdK}, but only ${gatheredShares.length} distinct share(s) are available.`,
          thresholdK,
          availableCount: gatheredShares.length,
          neededCount: thresholdK - gatheredShares.length
        }
      });
    }

    // Reconstruct secret key using Shamir Lagrange interpolation over GF(256)
    const reconstructedKey = combineShares(gatheredShares, thresholdK);

    // If file.passwordHash was missing, update it so direct download link also works
    if (!file.passwordHash && reconstructedKey) {
      const derivedHash = crypto.createHash("sha256").update(reconstructedKey).digest("hex");
      await prisma.file.update({
        where: { id: file.id },
        data: { passwordHash: derivedHash }
      }).catch(() => undefined);
    }

    // Generate S3 download URL for the encrypted file
    const downloadUrl = await generateDownloadUrl(file.storedName, file.originalName);

    // Log the successful reconstruction
    await prisma.activityLog.create({
      data: {
        fileId: file.id,
        userId,
        ipAddress: req.ip || null,
        userAgent: req.headers["user-agent"] || null,
        action: "SHAMIR_RECONSTRUCT",
        success: true,
        failureReason: null
      }
    });

    return res.json({
      success: true,
      data: {
        reconstructedKey,
        downloadUrl,
        thresholdK,
        sharesUsed: gatheredShares.length,
        file: {
          id: file.id,
          token: file.token,
          originalName: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          isEncrypted: file.isEncrypted,
          iv: file.iv,
          salt: file.salt
        }
      }
    });
  } catch (error) {
    console.error("[GroupController] reconstructFileKey error:", error);
    return res.status(500).json({
      success: false,
      error: { code: "RECONSTRUCTION_FAILED", message: error instanceof Error ? error.message : "Failed to reconstruct secret key." }
    });
  }
}
