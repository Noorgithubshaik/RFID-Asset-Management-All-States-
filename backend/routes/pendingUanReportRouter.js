import express from "express";
import {
    getPendingUanSummary,
    getPaginatedPendingUans
} from "../controllers/PendingUanReportController.js";

const router = express.Router();

router.get("/getPendingUanSummary", getPendingUanSummary);
router.post("/getPaginatedPendingUans", getPaginatedPendingUans);

export default router;