// Downloads each state's emblem from Wikipedia / Wikimedia Commons into src/images/states/<CODE>.png
// and writes src/images/states/SOURCES.md (where each file came from).
//   node scripts/fetch-state-logos.mjs
// A state without its own emblem page gets the Emblem of India (IN.png).
// Replace any file with the department's official logo, keeping the same name.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "..", "src", "images", "states");
fs.mkdirSync(outDir, { recursive: true });

const UA = { "User-Agent": "RFIDAssetManagement/1.0 (state logo fetch; contact: admin@cal-on)" };

// code -> Wikipedia page titles to try, in order
const PAGES = {
    IN: ["Emblem_of_India"],
    AP: ["Emblem_of_Andhra_Pradesh"],
    AR: ["Emblem_of_Arunachal_Pradesh"],
    AS: ["Emblem_of_Assam"],
    BR: ["Emblem_of_Bihar"],
    CT: ["Emblem_of_Chhattisgarh"],
    GA: ["Emblem_of_Goa"],
    GJ: ["Emblem_of_Gujarat"],
    HR: ["Emblem_of_Haryana"],
    HP: ["Emblem_of_Himachal_Pradesh"],
    JH: ["Emblem_of_Jharkhand"],
    KA: ["Emblem_of_Karnataka"],
    KL: ["Emblem_of_Kerala"],
    MP: ["Emblem_of_Madhya_Pradesh"],
    MH: ["Seal_of_Maharashtra", "Emblem_of_Maharashtra"],
    MN: ["Emblem_of_Manipur"],
    ML: ["Emblem_of_Meghalaya"],
    MZ: ["Emblem_of_Mizoram"],
    NL: ["Emblem_of_Nagaland"],
    OR: ["Emblem_of_Odisha"],
    PB: ["Emblem_of_Punjab", "Seal_of_Punjab,_India"],
    RJ: ["Emblem_of_Rajasthan"],
    SK: ["Emblem_of_Sikkim"],
    TN: ["Emblem_of_Tamil_Nadu"],
    TS: ["Emblem_of_Telangana"],
    TR: ["Emblem_of_Tripura"],
    UP: ["Emblem_of_Uttar_Pradesh"],
    UK: ["Emblem_of_Uttarakhand"],
    WB: ["Emblem_of_West_Bengal"],
    DL: ["Emblem_of_Delhi"],
    JK: ["Emblem_of_Jammu_and_Kashmir"],
    PY: ["Emblem_of_Puducherry"],
};

const sources = ["# State logos", "", "Downloaded by `scripts/fetch-state-logos.mjs` from Wikipedia / Wikimedia Commons.", "Replace a file with the department's own logo (same file name) when the state supplies one.", "", "| Code | File | Source page |", "|---|---|---|"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --missing: only fetch states that have no file yet (re-run after a rate limit)
const ONLY_MISSING = process.argv.includes("--missing");
const getRetry = async (url) => {
    for (let i = 0; i < 4; i++) {
        const r = await fetch(url, { headers: UA });
        if (r.status !== 429) return r;
        await sleep(3000 * (i + 1));
    }
    return fetch(url, { headers: UA });
};

for (const [code, titles] of Object.entries(PAGES)) {
    if (ONLY_MISSING && fs.existsSync(path.join(outDir, `${code}.png`))) {
        sources.push(`| ${code} | ${code}.png | https://en.wikipedia.org/wiki/${titles[0]} |`);
        continue;
    }
    let done = false;
    for (const title of titles) {
        try {
            const r = await getRetry(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
            if (!r.ok) { console.log(`${code}: ${title} HTTP ${r.status}`); continue; }
            const j = await r.json();
            if (j.type === "disambiguation") continue;
            const src = j.thumbnail?.source || j.originalimage?.source;
            if (!src) continue;
            const img = await getRetry(src);
            if (!img.ok) { console.log(`${code}: image HTTP ${img.status}`); continue; }
            const buf = Buffer.from(await img.arrayBuffer());
            fs.writeFileSync(path.join(outDir, `${code}.png`), buf);
            sources.push(`| ${code} | ${code}.png | ${j.content_urls?.desktop?.page || title} |`);
            console.log(`${code}: ok (${title}, ${buf.length} bytes)`);
            done = true;
            break;
        } catch (e) {
            console.log(`${code}: ${title} failed - ${e.message}`);
        }
    }
    if (!done) {
        sources.push(`| ${code} | (none, uses IN.png) | - |`);
        console.log(`${code}: NOT FOUND, the app will use IN.png`);
    }
    await sleep(1200); // be polite to the API
}

fs.writeFileSync(path.join(outDir, "SOURCES.md"), sources.join("\n") + "\n");
