import express from "express";
import {
    getPartyOptions,
    getPaginatedTagCycleHistory,
    getCycleCloses,
    getCycleCloseTags,
    checkCycleTags

} from "../controllers/TagCycleReportController.js";

const router = express.Router();

// GET /tagCycleReportRoutes/getPartyOptions/DEPT|RM|GD|ML|FPS|TAGBOX
router.get("/getPartyOptions/:type", getPartyOptions);

// POST /tagCycleReportRoutes/getPaginatedTagCycleHistory
router.post("/getPaginatedTagCycleHistory", getPaginatedTagCycleHistory);
router.get("/getCycleCloses", getCycleCloses);
router.get("/getCycleCloseTags/:CycleCloseID", getCycleCloseTags);
router.post("/checkCycleTags", checkCycleTags);

export default router;

// -----------------------------------------------------------------
// Register in server.js, next to your other routers:
//
//   import tagCycleReportRouter from './routes/tagCycleReportRouter.js';
//   app.use('/tagCycleReportRoutes', tagCycleReportRouter);
// -----------------------------------------------------------------