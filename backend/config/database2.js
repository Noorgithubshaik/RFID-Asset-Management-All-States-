import { Sequelize } from "sequelize";
import CryptoJS from "crypto-js";
//import  DataBase  from "mysql2";

var reconnectOptions = {
    max_retries: 999,
    onRetry: function (count) {
        console.log("connection lost, trying to reconnect (" + count + ")");
    }
};

const db = new Sequelize('transcil', 'v', 'Vnkt@1234', {
    port:3307,
    host: "infant.calonev.com",
    dialect: "mysql",
    timezone: '+05:30',
    reconnect: reconnectOptions || true
});


const aesKey = CryptoJS.enc.Utf8.parse('calonevvcalonevvcalonevvcalonevv');
const aesIv = CryptoJS.enc.Utf8.parse('0123456789abcdef');
const aesOptions = {
    iv: aesIv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
};

export { db, aesKey, aesIv, aesOptions };