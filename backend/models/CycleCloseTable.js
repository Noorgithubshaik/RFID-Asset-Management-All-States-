import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';


const { DataTypes } = Sequelize;
const CycleClose = db.define('cycleclose', {
    CycleCloseID: {
        type: DataTypes.STRING,
        required: true
    },
    TagsCount: {
        type: DataTypes.STRING,
        required: true
    },
    CycleCloseDate: {
        type: DataTypes.DATE,
        required: true
    },
    RestorePointID: {
        type: DataTypes.STRING,
        required: true
    },
    Latitude: {
        type: DataTypes.STRING,
        required: true
    },
    Longitude: {
        type: DataTypes.STRING,
        required: true
    },
    AddedBy: {
        type: DataTypes.STRING,
        required: true
    }
}, {
    freezeTableName: true,
    timestamps: false
});

CycleClose.removeAttribute('id');
export default CycleClose