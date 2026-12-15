import express from "express";
import {
    searchTags,
    getTagJourney,
    getTrackingSamples,
    getActiveSummary,
    getActiveCycles,
    getCompletedSummary,
    getCompletedCycles,
    getReusedTags,
} from "../controllers/TagTrackingController.js";

const router = express.Router();
router.get("/search", searchTags);
router.get("/tag", getTagJourney);
router.get("/samples", getTrackingSamples);
router.get("/activeSummary", getActiveSummary);
router.post("/activeCycles", getActiveCycles);
router.get("/completedSummary", getCompletedSummary);
router.post("/completedCycles", getCompletedCycles);
router.get("/reusedTags", getReusedTags);
export default router;
