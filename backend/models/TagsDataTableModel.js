import { Sequelize } from "sequelize";
import { db, aesKey, aesOptions } from '../config/database.js';

const { DataTypes } = Sequelize;
const TagsDatas = db.define('tagsdata', {
    TagBoxCode: {
        type: DataTypes.STRING
    },
    DeviceID: {
        type: DataTypes.STRING
    },
    DeptID: {
        type: DataTypes.STRING
    },
    RiceMillID: {
        type: DataTypes.STRING
    },
    RMFCIUan: {
        type: DataTypes.STRING
    },
    FCIID: {
        type: DataTypes.STRING
    },
    FCIMSUan: {
        type: DataTypes.STRING
    },
    MSID: {
        type: DataTypes.STRING
    },
    UniqueSerialNo: {
        type: DataTypes.STRING
    },
    RationShopID: {
        type: DataTypes.STRING
    },
    InternalID1: {
        type: DataTypes.STRING,
        primaryKey: true
    },
    InternalID2: {
        type: DataTypes.STRING
    },
    EPC: {
        type: DataTypes.STRING
    },
    UsedCount: {
        type: DataTypes.STRING
    },
    CycleNo: {
        type: DataTypes.STRING
    },
    Status: {
        type: DataTypes.STRING
    },
    RMAssignedStatus: {
        type: DataTypes.STRING
    },

    DeptAssignedStatus: {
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
    DeptReassignedStatus: {
        type: DataTypes.STRING
    },
    RMReadStatus: {
        type: DataTypes.STRING
    },
    DateAssignedRM: {
        type: DataTypes.DATE
    },
    DateAssigned: {
        type: DataTypes.DATE
    },
    DateAssignedDEPT: {
        type: DataTypes.DATE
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

    DateReassignedDEPT: {
        type: DataTypes.DATE
    },
    CreatedDate: {
        type: DataTypes.DATE
    },
    TagAddedBy: {
        type: DataTypes.STRING(100)
    }

}, {
    freezeTableName: true,
    timestamps: false
});
TagsDatas.removeAttribute('id');
export default TagsDatas