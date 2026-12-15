import StateTable from "../models/StateTableModel.js";

export const getAllStateTable = async (req, res) => {
    try {
        const stateTable = await StateTable.findAll();
        res.json(stateTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}

export const getPartialStateTable = async (req, res) => {
    try {
        const statePTable = await StateTable.find({
            attributes: ['StateCode', 'StateName']
        });
        res.json(statePTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}

export const getStateById = async (req, res) => {
    try {
        const stateIDTable = await StateTable.findOne({
            where: {StateCode: req.params.statecode}
        });
        res.json(stateIDTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}

export const getStateIDByStateName = async (req, res) => {
    try {
        const stateIDTable = await StateTable.findOne({
            where: {StateName: req.params.stateName}
        });
        res.json(stateIDTable);
    } catch (error) {
        res.status(500).json({message: 'An error occurred while fetching data.', error: error});
    }
}