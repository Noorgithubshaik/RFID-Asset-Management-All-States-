import express from "express";
import {
  getSessionTimeout,
  saveSessionTimeout,
} from "../controllers/SessionTimeoutController.js";

const router = express.Router();

router.get("/getSessionTimeout", getSessionTimeout);
router.post("/saveSessionTimeout", saveSessionTimeout);

export default router;
