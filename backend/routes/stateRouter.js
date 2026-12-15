import express from "express";

import {
getAllStateTable,
        getPartialStateTable,
        getStateById,
        getStateIDByStateName
        } from "../controllers/StateTable.js";

const stateRouter = express.Router();
stateRouter.get('/getAllState', getAllStateTable);
stateRouter.get('/partialState', getPartialStateTable);
stateRouter.get('/getStateById/:statecode', getStateById);
stateRouter.get('/getStateIDByStateName/:stateName', getStateIDByStateName);

export default stateRouter;