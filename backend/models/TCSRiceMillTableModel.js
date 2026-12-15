import { Sequelize } from "sequelize";
import { db } from "../config/database.js";

const {DataTypes} = Sequelize;

const RiceMill = db.define('rice_mills', {

    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    pcc_name: {
        type: DataTypes.STRING(500),
        allowNull: true
    },

    user_id: {
        type: DataTypes.STRING(50),
        allowNull: true
    },

    pcc_code: {
        type: DataTypes.STRING(50),
        allowNull: true
    },

    status: {
        type: DataTypes.CHAR(1),
        allowNull: true
    }

}, {
    freezeTableName: true,
    timestamps: false
});

export default RiceMill;