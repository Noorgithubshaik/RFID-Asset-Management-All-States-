import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';


const { DataTypes } = Sequelize;
const TagBoxs = db.define('tagboxs', {
    TagBoxCode: {
        type: DataTypes.STRING,
        required: true
    },
    TagsCount: {
        type: DataTypes.STRING,
        required: true
    },
    AssignedRiceMillDate: {
        type: DataTypes.DATE
    },
    TagBoxedDate: {
        type: DataTypes.DATE
    },
    AssignedRiceMillStatus: {
        type: DataTypes.STRING
    },
    RicemillID: {
        type: DataTypes.STRING
    },
    DepartmentID: {
        type: DataTypes.STRING
    },
    AssignedDeptStatus: {
        type: DataTypes.STRING
    },
    AssinedDeptDate: {
        type: DataTypes.DATE
    },
    UserSelected: {
        type: DataTypes.STRING
    },

    FCIID: {
        type: DataTypes.STRING
    },
    MSID: {
        type: DataTypes.STRING
    },

    RationShopID: {
        type: DataTypes.STRING
    },

    FCIAssignedStatus: {
        type: DataTypes.STRING
    },
    MLSAssignedStatus: {
        type: DataTypes.STRING
    },
    RSAssignedStatus: {
        type: DataTypes.STRING
    },

    DateAssignedFCI: {
        type: DataTypes.DATE
    },
    DateAssignedMLS: {
        type: DataTypes.DATE
    },
    DateAssignedRS: {
        type: DataTypes.DATE
    },

}, {
    freezeTableName: true,
    timestamps: false
});

TagBoxs.removeAttribute('id');
export default TagBoxs