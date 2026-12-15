import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';


const { DataTypes } = Sequelize;
const CycleCloseTagsHistory = db.define('cycleclosetagshistory', {
    CycleCloseTagID: {
        type: DataTypes.STRING,
        required: true
    },
    LastTagBoxCode: {
        type: DataTypes.STRING,
        required: true
    },
    UniqueSerialNo: {
        type: DataTypes.STRING,
        required: true
    },
    InternalID1: {
        type: DataTypes.STRING,
        required: true
    },
    LastCycleNo: {
        type: DataTypes.STRING,
        required: true
    },
    CycleCloseID: {
        type: DataTypes.STRING,
        required: true
    },
    CloseDate: {
        type: DataTypes.DATE,
        required: true
    }
}, {
    freezeTableName: true,
    timestamps: false
});

CycleCloseTagsHistory.removeAttribute('id');
export default CycleCloseTagsHistory