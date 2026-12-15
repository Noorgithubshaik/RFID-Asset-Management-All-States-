// routes/cmrTableRouter.js   (REPLACE the whole file)
import express from "express";
import { syncCmrTables, listCmrTables, getCmrChildRows } from "../controllers/CmrChildTables.js";

const router = express.Router();

// GET /cmrTableRoutes/sync/godown|fps|mill?season=&godownId=&miller_id=
//   creates the missing child tables for rows already in a master table
router.get("/sync/:source", syncCmrTables);

// GET /cmrTableRoutes/list?search=
//   all child tables
router.get("/list", listCmrTables);

// GET /cmrTableRoutes/rows/:table?page=1&limit=10&search=
//   the tags saved in one child table
router.get("/rows/:table", getCmrChildRows);

export default router;

// -----------------------------------------------------------------
// server.js, next to the other routers (only once):
//   import cmrTableRouter from './routes/cmrTableRouter.js';
//   app.use('/cmrTableRoutes', cmrTableRouter);
//
// Not routes (used inside the controllers, nothing to add here):
//   ensureCmrTables       - getPendingUans (godown / mill / fps)
//   prepareCmrChildTable  - pushTagsAgainstUan
//   insertCmrChildRows    - pushTagsAgainstUan
//
// The push API keeps its route in routes/tcsMillPendingUANno.js (unchanged):
//   router.post("/pushTagsAgainstUan", pushTagsAgainstUan);
//   -> POST /getMillsPendingUans/pushTagsAgainstUan
// -----------------------------------------------------------------
