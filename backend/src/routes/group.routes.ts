import { Router } from "express";
import {
  listUserGroups,
  createGroup,
  joinGroup,
  getGroupDetails,
  shareFileToGroup,
  leaveGroup
} from "../controllers/group.controller";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.get("/api/groups", requireAuth, listUserGroups);
router.post("/api/groups", requireAuth, createGroup);
router.post("/api/groups/join", requireAuth, joinGroup);
router.get("/api/groups/:groupId", requireAuth, getGroupDetails);
router.post("/api/groups/:groupId/files", requireAuth, shareFileToGroup);
router.delete("/api/groups/:groupId", requireAuth, leaveGroup);

export default router;
