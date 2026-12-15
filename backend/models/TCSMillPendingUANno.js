import { Sequelize } from "sequelize";
import { db } from "../config/database.js";

const { DataTypes } = Sequelize;

const MillPendingUANno = db.define('millpendinguanno', {

    slno: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    miller_id: {
        type: DataTypes.STRING(50),
        allowNull: true
    },

    created_date: {
        type: DataTypes.DATE,
        allowNull: true
    },

    serviceDateTime: {
        type: DataTypes.DATE,
        allowNull: true
    },
    season: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    uan_number: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    total: {
        type: DataTypes.INTEGER,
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

export default MillPendingUANno;

type: DataTypes.DATE