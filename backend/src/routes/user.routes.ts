import { Router } from "express";
import { getUserProfile, deleteUserFile } from "../controllers/user.controller";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.get("/api/user/profile", requireAuth, getUserProfile);
router.delete("/api/user/files/:token", requireAuth, deleteUserFile);

export default router;
