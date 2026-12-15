import express from "express";
import { getLocks, getLockedCount, releaseLocks } from "../controllers/LoginLock.js";

const router = express.Router();
router.post("/getLocks", getLocks);
router.post("/getLockedCount", getLockedCount);
router.post("/release", releaseLocks);

export default router;
