import CityTable from "../models/CityTableModel.js";

export const getAllCityTable = async (req, res) => {
    try {
        const cityTable = await CityTable.findAll();
        res.json(cityTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}


export const getPartialCityTable = async (req, res) => {
    try {
        //use findAll instead of find
        const cityPTable = await CityTable.find({
            attributes: ['CityCode', 'CityName', 'StateCode']
        });
        res.json(cityPTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}


export const getCityByStateCode = async (req, res) => {
    try {
        const stateCode = req.params.stateCode;
        const cityIDTable = await CityTable.findAll({
            where: {StateCode: req.params.stateCode}
        });
        res.json(cityIDTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}


export const getPostCityByStateCode = async (req, res) => {
    try {
        const stateCode = req.body.StateCode;
        const cityIDTable = await CityTable.findAll({
            where: {StateCode: stateCode}
        });
        res.json(cityIDTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}

export const getCityByCityCode = async (req, res) => {
    try {
        const cityCode = req.params.cityCode;
        const cityIDTable = await CityTable.findOne({
            where: {CityCode: cityCode}
        });
        res.json(cityIDTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}


export const getCityCodeByCityName = async (req, res) => {
    try {
        const cityName = req.params.cityName;
        const cityIDTable = await CityTable.findOne({
            where: {CityName: cityName}
        });
        res.json(cityIDTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}
