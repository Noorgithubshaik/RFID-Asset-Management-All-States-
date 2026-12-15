import CryptoJS from "crypto-js";

export const forbiddenRoles = ["superadmin", "super admin"];

export function increaseErrorID(val)
{
    val = Number(val) + 1;
    if (val < 10)
    {
        val = ("0000000" + val);
    } else if (val < 100)
    {
        val = ("000000" + val);
    } else if (val < 1000)
    {
        val = ("00000" + val);
    } else if (val < 10000)
    {
        val = ("0000" + val);
    } else if (val < 100000)
    {
        val = ("000" + val);
    } else if (val < 1000000)
    {
        val = ("00" + val);
    } else if (val < 10000000)
    {
        val = ("0" + val);
    }
    return val;
}

//title Case
export function  titleCase1(str) {
    var splitStr = str.toLowerCase().split(' ');
    for (var i = 0; i < splitStr.length; i++) {
        // You do not need to check if i is larger than splitStr length, as your for does that for you
        // Assign it back to the array
        splitStr[i] = splitStr[i].charAt(0).toUpperCase() + splitStr[i].substring(1);
    }
    // Directly return the joined string
    return splitStr.join(' ');
}

export function titleCase2(str) {
    if (!str)
        return "";
    return str
            .split(" ")
            .map(word => {
                // If the whole word is uppercase, keep it
                if (word === word.toUpperCase())
                    return word;
                // Otherwise title case it
                return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
            })
            .join(" ");
}

export function titleCase3(str) {
    if (!str)
        return "";

    return str
            .trim()
            .replace(/\s+/g, " ") // collapse multiple spaces
            .split(" ")
            .map(word => {
                if (word === word.toUpperCase())
                    return word;
                return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
            })
            .join(" ");
}

export function titleCase(str) {
    if (!str) return "";

    return str
        .trim()
        .replace(/\s+/g, " ")
        .split(" ")
        .map(word =>
            word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
        )
        .join(" ");
}

export const aesKey = CryptoJS.enc.Utf8.parse('calonevvcalonevvcalonevvcalonevv');
export const aesIv = CryptoJS.enc.Utf8.parse('0123456789abcdef');
export const aesOptions = {
    iv: aesIv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
};


export function dateDifferenceInMinutes(date1, date2) {
    var startTime = new Date(date1);
    var endTime = new Date(date2);
    var difference = endTime - startTime; // This will give difference in milliseconds
    var resultInMinutes = (difference / 3600000).toFixed(2); //hours
    //var resultInMinutes = Math.round(difference / 60000); //minutes
    /*const one_day = 1000 * 60 * 60 * 24;
     let result
     result = Math.ceil((endTime.getTime() - startTime.getTime()) / (one_day))
     console.log('date Converter result', result)
     if (result < 0) {
     return 0
     }
     return result*/
    //resultInMinutes = msToTime(difference)
    return resultInMinutes;
}

function msToTime(duration) {
    var milliseconds = Math.floor((duration % 1000) / 100),
            seconds = Math.floor((duration / 1000) % 60),
            minutes = Math.floor((duration / (1000 * 60)) % 60),
            hours = Math.floor((duration / (1000 * 60 * 60)) % 24);

    hours = (hours < 10) ? "0" + hours : hours;
    minutes = (minutes < 10) ? "0" + minutes : minutes;
    seconds = (seconds < 10) ? "0" + seconds : seconds;

    return hours + ":" + minutes + ":" + seconds + "." + milliseconds;
}


export function getDaySuffix(day) {
    if (day > 3 && day < 21)
        return 'th'; // special case for 11th-13th
    const lastDigit = day % 10;
    switch (lastDigit) {
        case 1:
            return 'st';
        case 2:
            return 'nd';
        case 3:
            return 'rd';
        default:
            return 'th';
    }
}

export function addSpaceAfter4Chars(number) {
    // Convert number to string and match groups of 4 characters
    const numStr = number.toString();
    return numStr.replace(/(\d{4})(?=\d)/g, '$1 '); // Adds space after every 4 digits
}


