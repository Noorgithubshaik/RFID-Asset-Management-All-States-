import express from "express";
import {
    getSeasons,
    getActiveSeasons,
    createSeason,
    updateSeason,
    setSeasonStatus,
    setCurrentSeason,
    deleteSeason,
    getLocations,
    getStates,
    getDistricts,
} from "../controllers/MasterController.js";

const router = express.Router();
router.get("/seasons", getSeasons);
router.get("/seasons/active", getActiveSeasons);
router.post("/seasons/create", createSeason);
router.post("/seasons/update/:id", updateSeason);
router.post("/seasons/status/:id", setSeasonStatus);
router.post("/seasons/current/:id", setCurrentSeason);
router.post("/seasons/delete/:id", deleteSeason);
router.post("/locations", getLocations);
router.get("/states", getStates);
router.post("/districts", getDistricts);
export default router;
