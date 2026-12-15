import express from "express";

import {
getAllCityTable,
        getPartialCityTable,
        getCityByStateCode,
        getPostCityByStateCode,
        getCityByCityCode,
        getCityCodeByCityName
        } from "../controllers/CityTable.js";

const cityRouter = express.Router();

cityRouter.get('/getAllCity', getAllCityTable);
cityRouter.get('/partialCity', getPartialCityTable);
cityRouter.get('/getCityByStateCode/:stateCode', getCityByStateCode);
cityRouter.get('/getCityByCityCode/:cityCode', getCityByCityCode);
cityRouter.post('/getPostCityByStateCode', getPostCityByStateCode);
cityRouter.get('/getCityCodeByCityName/:cityName', getCityCodeByCityName);

export default cityRouter;