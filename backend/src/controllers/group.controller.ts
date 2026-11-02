import { Response } from "express";
import crypto from "crypto";
import prisma from "../lib/prisma";
import { AuthenticatedRequest } from "../middleware/auth";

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

    const file = await prisma.file.findUnique({
      where: { token: fileToken }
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
