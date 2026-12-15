import express from "express";
import {
    getInventorySummary,
    getLocationStock,
    getRfidStockSummary,
    getRfidStock,
    getBoxStockSummary,
    getBoxStock,
    getReconciliation,
} from "../controllers/InventoryController.js";

const router = express.Router();
router.get("/summary", getInventorySummary);
router.post("/locationStock", getLocationStock);
router.get("/rfidStockSummary", getRfidStockSummary);
router.post("/rfidStock", getRfidStock);
router.get("/boxStockSummary", getBoxStockSummary);
router.post("/boxStock", getBoxStock);
router.post("/reconciliation", getReconciliation);
export default router;
