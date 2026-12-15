import express from "express";
import { getOperationsSummary, getOverview } from "../controllers/DashboardController.js";

const router = express.Router();
router.get("/getOperationsSummary", getOperationsSummary);
router.get("/getOverview", getOverview);
export default router;
