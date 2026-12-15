import express from "express";
import { db, aesKey, aesOptions } from "./config/database.js";
import cors from "cors";
import bodyParser from 'body-parser';
import path from 'path';

//**************
import pkg from 'whatsapp-web.js';
const { Client, LocalAuth } = pkg;

import qrcode from 'qrcode-terminal';

import permissionsRoutes from "./routes/permissionsRouter.js";
import adminRoutes from "./routes/adminRouter.js";
import roleRoutes from "./routes/roleRouter.js";
import superAdminRoutes from "./routes/superAdminRouter.js";
import fciRoutes from "./routes/fciRouter.js";
import riceMillRoutes from "./routes/ricemillRouter.js";
import mlstoreRoutes from "./routes/mlstoreRouter.js";
import rationShopRoutes from "./routes/rationShopRouter.js";
import errorRoutes from "./routes/errorLogRouter.js";
import { captureApiErrors, logServerError } from "./controllers/ErrorLogTable.js";
import cityRoutes from "./routes/cityRouter.js";
import stateRoutes from "./routes/stateRouter.js";
import userLogRouter from "./routes/userLogRouter.js";
import tagsDatasRoutes from "./routes/tagsdatasRouter.js";
import tagCycleReportRouter from "./routes/tagCycleReportRouter.js";
import uniqueSerialRoutes from "./routes/uniqueserialRouter.js";

import tcsRiceMillRoutes from "./routes/tcsRiceMillRouter.js";

import tcsDeptRoutes from "./routes/tcsDeptRouter.js";

import tcsDownRoutes from "./routes/tcsGodownRouter.js";
import tcsDownCMRRoutes from "./routes/tcsGodownRouterCMR.js";
import tcsmlspointRouter from "./routes/tcsmlspointRouter.js";
import tcsfpspointRouter from "./routes/tcsfpspointRouter.js";

import fairPriceShopRoutes from "./routes/fairPriceShopRouter.js"

import tagBoxRouter from "./routes/tagBoxRouter.js"
import tagsHistoryRouter from "./routes/tagsHistoryRouter.js";

import settingsRouter from "./routes/settingsRouter.js"
import sessionTimeoutRouter from "./routes/sessionTimeoutRouter.js";

//new
import getMillsPendingUans from "./routes/tcsMillPendingUANno.js";
import getGodownPendingUans from "./routes/tcsGodownPendingUANno.js";
import getFPSPendingUans from "./routes/tcsFPSPendingUANno.js"

import pendingUanReportRouter from "./routes/pendingUanReportRouter.js";
import deptRoutes from "./routes/deptRouter.js";
import entityAuthRoutes from "./routes/entityAuthRouter.js";
import loginLockRoutes from "./routes/loginLockRouter.js";

import { requireApiToken } from "./controllers/ApiAuth.js";
import { stateMiddleware, currentState } from "./config/stateContext.js";
import axios from "axios";

// The APSCSCL integration (stagepps.ap.gov.in: Load data, UAN pull, tag push) belongs to
// Andhra Pradesh. Calls made while serving another state are refused, so AP data is never
// saved under another state. Requests without a state (background jobs) are AP.
axios.interceptors.request.use((config) => {
    const state = currentState();
    let host = "";
    try { host = new URL(config.url, config.baseURL).hostname; } catch (e) { host = ""; }
    if (state && state !== "AP" && /(^|\.)ap\.gov\.in$/i.test(host)) {
        const err = new Error(`The APSCSCL connection is only available for Andhra Pradesh (current state: ${state}).`);
        err.code = "STATE_NOT_SUPPORTED";
        throw err;
    }
    return config;
});
import apiAuthRoutes from "./routes/apiAuthRouter.js";
import cmrTableRouter from './routes/cmrTableRouter.js';
import profileRoutes from "./routes/profileRouter.js";
import dashboardRoutes from "./routes/dashboardRouter.js";
import tagTrackingRoutes from "./routes/tagTrackingRouter.js";
import inventoryRoutes from "./routes/inventoryRouter.js";
import masterRoutes from "./routes/masterRouter.js";
import dispatchRoutes from "./routes/dispatchRouter.js";
import { requestLogger } from "./middleware/requestLogger.js";

const STARTED_AT = Date.now();


const app = express();
try {
    db.authenticate();
    console.log('Database connected...');
} catch (error) {
    console.error('Connection error:', error);
}
// ===========================
// RUN ONCE IMMEDIATELY
// ===========================
//await create6MonthsPartitions();
//partitions

app.use(cors());
//app.use(cors({ maxAge: 86400 }));   // instead of  app.use(cors());

//app.use(express.json());

app.use(express.json({ limit: '50mb' }));
// reads the X-State-Code header; every database query below is then limited to that state
app.use(stateMiddleware);
// one line per API call in this window (LOG_REQUESTS=false switches it off)
app.use(requestLogger);
//app.use(requireApiToken);

// GET /health -> is the API up, can it reach the database (used by the web app's status dot)
app.get('/health', async (req, res) => {
    let database = "up";
    try {
        await db.query("SELECT 1");
    } catch (error) {
        database = "down";
    }
    res.status(database === "up" ? 200 : 503).json({
        status: database === "up" ? "ok" : "degraded",
        database,
        state: req.stateCode,
        uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
        time: new Date().toISOString(),
    });
});

app.use(express.static('D:/RicemanagementPhotos/'));

//bodyParser.json([options])  
app.use('/permissionsRoutes', permissionsRoutes);
app.use('/adminRoutes', adminRoutes);
app.use('/roleRoutes', roleRoutes);
app.use(express.static('D:/TranscilPhotos/'));
app.use('/superAdminRoutes', superAdminRoutes);
app.use('/fciRoutes', fciRoutes);
app.use('/riceMillRoutes', riceMillRoutes);
app.use('/mlstoreRoutes', mlstoreRoutes);
app.use('/rationShopRoutes', rationShopRoutes);
app.use('/errorRoutes', errorRoutes);
app.use(captureApiErrors);
app.use('/stateRoutes', stateRoutes);
app.use('/cityRoutes', cityRoutes);
app.use('/tagsDatasRoutes', tagsDatasRoutes);
app.use('/uniqueSerialRoutes', uniqueSerialRoutes);
app.use('/tcsRiceMillRoutes', tcsRiceMillRoutes);
app.use('/userLogRoutes', userLogRouter);
app.use('/tcsDeptRoutes', tcsDeptRoutes);

app.use('/tagCycleReportRoutes', tagCycleReportRouter);

app.use('/fairPriceShopRoutes', fairPriceShopRoutes);

app.use('/tcsDownRoutes', tcsDownRoutes);
app.use('/tcsDownCMRRoutes', tcsDownCMRRoutes);
app.use('/tcsmlspointRoutes', tcsmlspointRouter);
app.use('/tcsfpspointRoutes', tcsfpspointRouter);

app.use('/tagBoxRoutes', tagBoxRouter);

app.use('/settingsRoutes', settingsRouter);
app.use('/sessionTimeoutRoutes', sessionTimeoutRouter);


//new
app.use('/getMillsPendingUans', getMillsPendingUans);
app.use('/getGodownPendingUans', getGodownPendingUans);
app.use('/getFPSPendingUans', getFPSPendingUans);
app.use('/tagsHistoryRoutes', tagsHistoryRouter);
app.use('/pendingUanReportRoutes', pendingUanReportRouter);

app.use('/deptRoutes', deptRoutes);
app.use('/entityAuthRoutes', entityAuthRoutes);
app.use('/loginLockRoutes', loginLockRoutes);

app.use('/apiAuthRoutes', apiAuthRoutes);
app.use('/cmrTableRoutes', cmrTableRouter);
app.use('/profileRoutes', profileRoutes);
app.use('/dashboardRoutes', dashboardRoutes);
app.use('/tagTrackingRoutes', tagTrackingRoutes);
app.use('/inventoryRoutes', inventoryRoutes);
app.use('/masterRoutes', masterRoutes);
app.use('/dispatchRoutes', dispatchRoutes);


app.use((err, req, res, next) => {
    console.error("Server Error:", err);
    res.locals.errorLogged = true;
    logServerError(err, req, { HttpStatus: "500" });
    res.status(500).send("Internal Server Error");
});


process.stdout.write(`\x1b]0;Rice Management DB - Port ${5055}\x07`);
app.listen(5055, () => console.log('Rice Management Server up and running...5055'));

process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason);
    logServerError(reason instanceof Error ? reason : new Error(String(reason)), null, { FunctionName: "unhandledRejection" });
});
process.on("uncaughtException", (err) => {
    console.error("Uncaught exception:", err);
    // store it, then stop like before so Forever restarts the server
    logServerError(err, null, { FunctionName: "uncaughtException" }).finally(() => process.exit(1));
    setTimeout(() => process.exit(1), 3000).unref();
});