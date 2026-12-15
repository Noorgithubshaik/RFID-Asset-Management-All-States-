
import { Sequelize } from "sequelize";
import { db } from "../config/database.js";

const { DataTypes } = Sequelize;

const GodownPendingUANno = db.define(
    "godownpendinguanno",
    {

        slno: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },

        godownId: {
            type: DataTypes.STRING(20),
            allowNull: true
        },

        truck_gen_date: {
            type: DataTypes.DATE,
            allowNull: true
        },

        serviceDateTime: {
            type: DataTypes.DATE,
            allowNull: true
        },

        vehicle_no: {
            type: DataTypes.STRING(20),
            allowNull: true
        },

        cmr_transid: {
            type: DataTypes.STRING(40),
            allowNull: true
        },

        season: {
            type: DataTypes.STRING(20),
            allowNull: true
        },

        uan_number: {
            type: DataTypes.STRING(20),
            allowNull: true
        },

        no_bags: {
            type: DataTypes.INTEGER,
            allowNull: true,
            defaultValue: 580
        },

        miller_id: {
            type: DataTypes.STRING(20),
            allowNull: true
        },

        status: {
            type: DataTypes.CHAR(1),
            allowNull: true
        }

    },
    {
        freezeTableName: true,
        timestamps: false
    }
);

export default GodownPendingUANno;
