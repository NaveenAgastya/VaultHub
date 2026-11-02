import { Router } from "express";
import {
  listUserGroups,
  createGroup,
  joinGroup,
  getGroupDetails,
  shareFileToGroup,
  leaveGroup,
  updateGroupThreshold,
  getFileShards,
  initializeFileShards,
  contributeFileShard,
  reconstructFileKey
} from "../controllers/group.controller";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.get("/api/groups", requireAuth, listUserGroups);
router.post("/api/groups", requireAuth, createGroup);
router.post("/api/groups/join", requireAuth, joinGroup);
router.get("/api/groups/:groupId", requireAuth, getGroupDetails);
router.patch("/api/groups/:groupId/threshold", requireAuth, updateGroupThreshold);
router.post("/api/groups/:groupId/files", requireAuth, shareFileToGroup);
router.delete("/api/groups/:groupId", requireAuth, leaveGroup);

// Shamir's Secret Sharing (k-of-n) routes
router.get("/api/groups/:groupId/files/:fileId/shards", requireAuth, getFileShards);
router.post("/api/groups/:groupId/files/:fileId/shards", requireAuth, initializeFileShards);
router.post("/api/groups/:groupId/files/:fileId/contribute", requireAuth, contributeFileShard);
router.post("/api/groups/:groupId/files/:fileId/reconstruct", requireAuth, reconstructFileKey);

export default router;
