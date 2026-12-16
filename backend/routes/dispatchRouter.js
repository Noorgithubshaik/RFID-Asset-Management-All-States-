import express from "express";
import {
    getDispatchOptions,
    searchLocations,
    getDispatchSummary,
    listDispatches,
    getDispatch,
    createDispatch,
    updateDispatch,
    addDispatchTags,
    removeDispatchTags,
    dispatchTruck,
    receiveTruck,
    cancelDispatch,
    acknowledgeDispatch,
    getCmrSummary,
} from "../controllers/DispatchController.js";

const router = express.Router();
router.get("/options", getDispatchOptions);
router.get("/locations", searchLocations);
router.get("/summary", getDispatchSummary);
router.post("/list", listDispatches);
router.get("/get/:id", getDispatch);
router.post("/create", createDispatch);
router.post("/update/:id", updateDispatch);
router.post("/addTags/:id", addDispatchTags);
router.post("/removeTags/:id", removeDispatchTags);
router.post("/dispatch/:id", dispatchTruck);
router.post("/receive/:id", receiveTruck);
router.post("/cancel/:id", cancelDispatch);
router.post("/acknowledge/:id", acknowledgeDispatch);
router.get("/cmrSummary", getCmrSummary);
export default router;
