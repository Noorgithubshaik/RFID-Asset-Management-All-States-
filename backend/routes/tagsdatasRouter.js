import express from "express";
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import CryptoJS from "crypto-js";
import { db, aesKey, aesOptions } from '../config/database.js';

import {
        getAllTags,
        getAllTagsLocation,
        updateTagsLocation,
        getTagsAssignedHistory,
        getPaginatedTags,
        getAllFromToPaginatedTags,
        createTagsRM,
        createTags,
        createTagsFCI,
        getRFIDList,
        checkQRCode,
        checkRFIDCode,
        getPaginatedRiceMillTags,
        getPaginatedRiceMillTagsRMID,
        createTagsRMFCI,
        getPaginatedFCITags,
        createTagsFCIMLS,
        getPaginatedMLSTags,
        createTagsMLSRS,
        getPaginatedRSTags,
        getAllTagBoxCodes,
        getRFIDsByTagBox,

        getPaginatedTagsDatas,
        getPaginatedTagsDatasMapped,
        getTotalTagsCount,

        getPaginatedTagsDatasForDept,

        closeRFIDTags,

        getAllTagBoxIDs,
        getTagsByTagBoxID,
        validateRFIDs,
        saveValidatedRFIDs,
        getPaginatedGodowns,
        getPaginatedMLSPoints,
        getPaginatedFPS,
        getTagBoxesForEntity,
        getTagsForEntityBox,
        getTagBoxSummary,

        lookupTagStatus,
        disableTags,
        enableTags,
        getPaginatedDisabledTags,
        getEntityTagCounts,
        getEntityTags


} from "../controllers/TagsDatasTable.js";

const router = express.Router();

router.post('/getPaginatedTagsDatasMapped', getPaginatedTagsDatasMapped);
router.get("/getTotalTagsCount", getTotalTagsCount);
router.post('/createTagsRM', createTagsRM);
router.post('/createTags', createTags);

router.post('/checkQRCode', checkQRCode);
router.post('/checkRFIDCode', checkRFIDCode);
router.post('/getRFIDList', getRFIDList);

router.get(
        "/getPaginated",
        getPaginatedTagsDatas
);

router.get("/getTagsByTagBoxID/:TagBoxID", getTagsByTagBoxID);

router.get(
        "/getPaginatedTagsDatasForDept",
        getPaginatedTagsDatasForDept
);

router.post('/getPaginatedTags', getPaginatedTags);
router.post('/createTagsFCI', createTagsFCI);
router.get('/getPaginatedRiceMillTagsRMID/:riceMillID', getPaginatedRiceMillTagsRMID);
router.post('/getPaginatedRiceMillTags', getPaginatedRiceMillTags);
router.post('/createTagsRMFCI', createTagsRMFCI);
router.post('/getPaginatedFCITags', getPaginatedFCITags);
router.post('/createTagsFCIMLS', createTagsFCIMLS);
router.get('/getPaginatedMLSTags/:mlsID', getPaginatedMLSTags);
router.post('/createTagsMLSRS', createTagsMLSRS);
router.get('/getPaginatedRSTags/:rationShopID', getPaginatedRSTags);
router.get('/getAllTags/:ricemillID', getAllTags);//remove later
router.get('/getAllTagsLocation/:locationID/:locationType', getAllTagsLocation);
router.post('/updateTagsLocation', updateTagsLocation);


router.get('/getTagsAssignedHistory', getTagsAssignedHistory);
router.get('/getAllTagBoxIDs', getAllTagBoxIDs);

router.get('/getAllFromToPaginatedTags/:fromUnique/:toUnique', getAllFromToPaginatedTags);
router.get(
        "/getAllTagBoxCodes",
        getAllTagBoxCodes
);

router.get(
        "/getRFIDsByTagBox/:TagBoxCode",
        getRFIDsByTagBox
);


router.post(
        "/closeRFIDTags",
        closeRFIDTags
);
router.post(
        "/validateRFIDs",
        validateRFIDs
);

router.post(
        "/saveValidatedRFIDs",
        saveValidatedRFIDs
);

// routes/tagsDatasRoutes.js

router.get("/getPaginatedGodowns", getPaginatedGodowns);
router.get("/getPaginatedMLSPoints", getPaginatedMLSPoints);
router.get("/getPaginatedFPS", getPaginatedFPS);

router.get("/getTagBoxesForEntity/:entityType/:entityId", getTagBoxesForEntity);
router.get("/getTagsForEntityBox/:entityType/:entityId/:tagBoxCode", getTagsForEntityBox);

router.get("/getTagBoxSummary", getTagBoxSummary);
router.get("/lookupTagStatus/:code", lookupTagStatus);
router.post("/disableTags", disableTags);
router.post("/enableTags", enableTags);
router.post("/getPaginatedDisabledTags", getPaginatedDisabledTags);
router.post("/getEntityTagCounts", getEntityTagCounts);
router.get("/getEntityTags/:entityType", getEntityTags);


export default router;


