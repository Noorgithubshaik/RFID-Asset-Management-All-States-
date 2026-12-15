import { Sequelize } from "sequelize";
import { db } from "../config/database.js";

const { DataTypes } = Sequelize;

const Godown = db.define('mill_godown_details', {

    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    no_of_bags: {
        type: DataTypes.INTEGER
    },

    commodity_id: {
        type: DataTypes.INTEGER
    },

    godown_id: {
        type: DataTypes.BIGINT
    },

    vehicle_no: {
        type: DataTypes.STRING(20)
    },

    cmr_transaction_id: {
        type: DataTypes.STRING(50)
    },

    season: {
        type: DataTypes.STRING(20)
    },

    district_id: {
        type: DataTypes.STRING(10)
    },

    modified_date: {
        type: DataTypes.DATE
    },

    quantity_quintals: {
        type: DataTypes.DECIMAL(10, 2)
    },

    uan_number: {
        type: DataTypes.STRING(20)
    },

    miller_id: {
        type: DataTypes.BIGINT
    },
    status: {
        type: DataTypes.STRING(1)
    }

}, {
    freezeTableName: true,
    timestamps: false
});

export default Godown;