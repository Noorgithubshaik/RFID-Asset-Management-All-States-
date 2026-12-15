import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';

const { DataTypes } = Sequelize;
const UniqueSerials = db.define('uniqueserial', {
    SLNo: {
        type: DataTypes.STRING,
        primaryKey: true,
        autoIncrement: true
    },
    UniqueSerialNo: {
        type: DataTypes.STRING,
        primaryKey: true
    },
    CSNo: {
        type: DataTypes.STRING
    },
    SeasonURfid: {
        type: DataTypes.STRING
    },
    DateCreated: {
        type: DataTypes.DATE
    },

}, {
    freezeTableName: true,
    timestamps: false
});
UniqueSerials.removeAttribute('id');
export default UniqueSerials