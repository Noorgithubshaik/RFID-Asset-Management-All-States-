import express from "express";

import {
        getAllTagBoxTable,
        getAllTagBoxIDs,
        getPaginatedTagBoxes,
        getAllTagBoxIDsRM,
        getPaginatedTagBoxesRM,
        getAvailableTagBoxTable,
        getAssignedTagBoxTable,
        getRMAssignedTagBoxTable,
        assignTagBoxesToRiceMill,
        updateUserSelected,
        assignTagBoxesToDept,
        getAllCountTagBoxIDs,
        createTagBoxCode,
        getPaginatedGodowns,
        getPaginatedMLSPoints,
        getPaginatedFPS,
        getTagBoxesForEntity,
        getTagsForEntityBox,
        getSectorSummary,
        getDashboardSummary,
        getTagBoxesAll
        
} from "../controllers/TagBoxTable.js";

const tagBoxRouter = express.Router();

tagBoxRouter.get('/getAllTagBox', getAllTagBoxTable);
tagBoxRouter.get('/getAllTagBoxIDs', getAllTagBoxIDs);
tagBoxRouter.get('/getAllTagBoxIDsRM', getAllTagBoxIDsRM);
tagBoxRouter.get('/getPaginatedTagBoxesRM', getPaginatedTagBoxesRM);
tagBoxRouter.post("/assignTagBoxesToDept", assignTagBoxesToDept);

tagBoxRouter.get('/getPaginatedTagBoxes', getPaginatedTagBoxes);

tagBoxRouter.get('/getAvailableTagBox', getAvailableTagBoxTable);
tagBoxRouter.get('/getAssignedTagBox', getAssignedTagBoxTable);
tagBoxRouter.get('/getRMAssignedTagBox/:ricemillID', getRMAssignedTagBoxTable);
tagBoxRouter.post("/assignTagBoxesToRiceMill", assignTagBoxesToRiceMill);


tagBoxRouter.get("/getAllCountTagBoxIDs", getAllCountTagBoxIDs);
tagBoxRouter.post("/updateUserSelected", updateUserSelected);
tagBoxRouter.post("/createTagBoxCode", createTagBoxCode);

tagBoxRouter.get("/getPaginatedGodowns", getPaginatedGodowns);
tagBoxRouter.get("/getPaginatedMLSPoints", getPaginatedMLSPoints);
tagBoxRouter.get("/getPaginatedFPS", getPaginatedFPS);

tagBoxRouter.get("/getTagBoxesForEntity/:entityType/:entityId", getTagBoxesForEntity);
tagBoxRouter.get("/getTagsForEntityBox/:entityType/:entityId/:tagBoxCode", getTagsForEntityBox);
tagBoxRouter.get("/getSectorSummary/:sector", getSectorSummary);
tagBoxRouter.get("/getDashboardSummary", getDashboardSummary);
tagBoxRouter.get("/getTagBoxesAll", getTagBoxesAll);

export default tagBoxRouter;