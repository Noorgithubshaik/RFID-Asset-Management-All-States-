import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';
 
const {DataTypes} = Sequelize;
const weightment = db.define('weightment', {
    Slno: {
        type: DataTypes.STRING,
        autoIncrement: true,
        primaryKey: true
    },
    weight: {
        type: DataTypes.STRING,
        required: true
    },
    date: {
        type: DataTypes.DATE,
        required: true
    }
}, {
    freezeTableName: true,
    timestamps: false
});
weightment.removeAttribute('id');
export default weightment