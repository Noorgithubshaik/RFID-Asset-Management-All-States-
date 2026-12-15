// Detects the user's live city/state from their IP address and stores them
// in localStorage (no GPS permission prompt). Tries several free services
// in order so one being blocked or rate-limited doesn't break it.
const PROVIDERS = [
    {
        name: "ipwho.is",
        url: "https://ipwho.is/",
        parse: (d) => (d && d.success !== false ? { city: d.city, state: d.region } : null),
    },
    {
        name: "geojs.io",
        url: "https://get.geojs.io/v1/ip/geo.json",
        parse: (d) => (d && d.city ? { city: d.city, state: d.region } : null),
    },
    {
        name: "ipapi.co",
        url: "https://ipapi.co/json/",
        parse: (d) => (d && !d.error && d.city ? { city: d.city, state: d.region } : null),
    },
    {
        name: "ipinfo.io",
        url: "https://ipinfo.io/json",
        parse: (d) => (d && d.city ? { city: d.city, state: d.region } : null),
    },
];

const fetchWithTimeout = async (url, ms = 5000) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
        return await fetch(url, { signal: ctrl.signal });
    } finally {
        clearTimeout(t);
    }
};

export const detectAndStoreLocation = async () => {
    // clear any previous user's value first
    localStorage.removeItem("USER_CITY");
    localStorage.removeItem("USER_STATE");

    for (const p of PROVIDERS) {
        try {
            const r = await fetchWithTimeout(p.url);
            if (!r.ok) throw new Error("HTTP " + r.status);
            const loc = p.parse(await r.json());
            if (loc && (loc.city || loc.state)) {
                localStorage.setItem("USER_CITY", loc.city || "");
                localStorage.setItem("USER_STATE", loc.state || "");
                console.log("Location from", p.name, loc);
                return;
            }
        } catch (e) {
            console.log("Location lookup failed:", p.name, e.message);
        }
    }
    console.log("All location lookups failed");
};