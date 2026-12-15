// models/SettingsTableModel.js  (replace the whole file)
import { Sequelize } from "sequelize";
import { db } from '../config/database.js';
const { DataTypes } = Sequelize;
const Settings = db.define('settings', {
    SlNo: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    MaxCount: {
        type: DataTypes.INTEGER
    },
    // tag box code format: BoxPrefix + date part (BoxDateFormat) + BoxDigits running number
    BoxPrefix: {
        type: DataTypes.STRING(10)
    },
    BoxDateFormat: {
        type: DataTypes.STRING(10)
    },
    BoxDigits: {
        type: DataTypes.INTEGER
    },
    Status: {
        type: DataTypes.STRING
    },
    ImageDashboard: {
        type: DataTypes.STRING
    },
    LoginRequired: {
        type: DataTypes.STRING(1)
    },
    SerialPrefix: { type: DataTypes.STRING(20) },
    SerialDigits: { type: DataTypes.INTEGER },
    SerialStartNo: { type: DataTypes.BIGINT },
    CSNo: { type: DataTypes.STRING(100) },
    SeasonPrefix: { type: DataTypes.STRING(20) },
    SeasonDigits: { type: DataTypes.INTEGER },
    SeasonStartNo: { type: DataTypes.BIGINT },
    SeasonEndNo: { type: DataTypes.BIGINT },
    SerialUpdatedBy: { type: DataTypes.STRING(100) },
    SerialUpdatedOn: { type: DataTypes.DATE },
}, {
    freezeTableName: true,
    timestamps: false
});
export default Settings
