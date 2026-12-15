import express from "express";
import { openSession, getMode, setMode, clearMissing } from "../controllers/ApiAuth.js";

const router = express.Router();
router.post("/openSession", openSession);
router.get("/getMode", getMode);
router.post("/setMode", setMode);
router.post("/clearMissing", clearMissing);

export default router;
