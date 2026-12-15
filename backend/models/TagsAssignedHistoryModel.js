import { DataTypes } from "sequelize";
import { db } from "../config/database.js";

// PartyType values written when a tag/tagbox is assigned:
//   'DEPT' -> Department
//   'RM'   -> Rice Mill
//   'GD'   -> Buffer Godown / FCI
//   'ML'   -> MLS Point
//   'FPS'  -> Fair Price Shop
// (TagBoxID is independent of PartyType and is always populated.)

const TagsAssignedHistory = db.define(
    "TagsAssignedHistory",
    {
        SlNo: {
            type: DataTypes.BIGINT,
            primaryKey: true,
            autoIncrement: true
        },
        TagBoxID: {
            type: DataTypes.STRING
        },
        cmr_transaction_id: {
            type: DataTypes.STRING
        },
        LoadType: {
            type: DataTypes.STRING
        },
        FromCode: {
            type: DataTypes.STRING
        },
        FromPartyType: {
            type: DataTypes.STRING
        },
        ToPartyType: {
            type: DataTypes.STRING
        },
        ToCode: {
            type: DataTypes.STRING
        },
        InternalID1: {
            type: DataTypes.STRING
        },
        LoadDateTime: {
            type: DataTypes.DATE
        },
        UnLoadDateTime: {
            type: DataTypes.DATE
        },
        CycleNo: {
            type: DataTypes.STRING
        },
        CycleCompletedDate: {
            type: DataTypes.DATE
        },
        Season: {
            type: DataTypes.STRING
        }
    },
    {
        tableName: "TagsAssignedHistory",
        timestamps: false
    }
);

export default TagsAssignedHistory;