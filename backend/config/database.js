import { Sequelize } from "sequelize";
import CryptoJS from "crypto-js";
import { stateHooks, addStateAttribute } from "./stateContext.js";
//import  DataBase  from "mysql2";

var reconnectOptions = {
    max_retries: 999,
    onRetry: function (count) {
        console.log("connection lost, trying to reconnect (" + count + ")");
    }
};

// database/rfidassetmanagement.sql creates this database; DB_NAME overrides it
const db = new Sequelize(process.env.DB_NAME || "rfidassetmanagement", "root", "", {
    host: "localhost",
    dialect: "mysql",
    // every model gets a StateCode column and is filtered by the request's state (config/stateContext.js)
    define: { hooks: stateHooks },
    //timezone: "+05:30",
    logging: console.log,

    pool: {
        max: 20, // IMPORTANT
        min: 0,
        acquire: 60000, // 60 seconds
        idle: 10000
    },

    dialectOptions: {
        connectTimeout: 60000
    },

    retry: {
        max: 5, // Sequelize-supported retry
        match: [
            /ETIMEDOUT/,
            /ECONNRESET/,
            /EPIPE/,
            /PROTOCOL_CONNECTION_LOST/,
            /SequelizeConnectionAcquireTimeoutError/
        ]
    }
});


const aesKey = CryptoJS.enc.Utf8.parse('calonevvcalonevvcalonevvcalonevv');
db.addHook("beforeDefine", addStateAttribute);
const aesIv = CryptoJS.enc.Utf8.parse('0123456789abcdef');
const aesOptions = {
    iv: aesIv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
};

export { db, aesKey, aesIv, aesOptions };