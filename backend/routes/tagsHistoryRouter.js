import express from "express";
import {
    getPaginatedTagsHistory,
    getActivitySummary,
    createHistory,
    updateHistory,
    deleteHistory,
} from "../controllers/TagsHistoryController.js";
const router = express.Router();
router.post("/getPaginatedTagsHistory", getPaginatedTagsHistory);
router.post("/getActivitySummary", getActivitySummary);
router.post("/createHistory", createHistory);
router.post("/updateHistory/:slNo", updateHistory);
router.post("/deleteHistory/:slNo", deleteHistory);
export default router;
