// One line per API call in the server window (ported from the new backend's request logger):
//
//   [2026-12-08 10:43:34] POST   /tagsHistoryRoutes/createHistory          200    8ms  TS  ADTSDEMO01
//   [2026-12-08 10:43:40] POST   /adminRoutes/checkAdmin                   500    4ms  AP  -     Unable to ...
//        body: {"UserName":"AD26100002","Password":"***"}
//
// Environment options (all optional):
//   LOG_REQUESTS=true   false = switch the logger off
//   LOG_BODY=errors     errors (default) | all | none   when to print the request body
//   LOG_HEALTH=false    true = also log the /health checks the web app makes every 30 s
//   LOG_COLOR=auto      auto | true | false
//
// The user name is read from the login token for display only (it is not a login check).

const ENABLED = String(process.env.LOG_REQUESTS || "true").toLowerCase() !== "false";
const LOG_BODY = (process.env.LOG_BODY || "errors").toLowerCase();
const LOG_HEALTH = String(process.env.LOG_HEALTH || "false").toLowerCase() === "true";
const COLOR_SETTING = (process.env.LOG_COLOR || "auto").toLowerCase();
const useColor = COLOR_SETTING === "true" || (COLOR_SETTING === "auto" && process.stdout.isTTY);

const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const color = { dim: paint("2"), red: paint("31"), green: paint("32"), yellow: paint("33"), cyan: paint("36"), magenta: paint("35") };

const SECRET_KEYS = /pass(word)?|token|secret|authorization/i;
const MAX_BODY = 600;

const pad2 = (n) => String(n).padStart(2, "0");
const timestamp = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
};

const safeBody = (body) => {
    if (!body || typeof body !== "object" || Object.keys(body).length === 0) return null;
    const text = JSON.stringify(body, (key, value) => (key && SECRET_KEYS.test(key) ? "***" : value));
    return text.length > MAX_BODY ? `${text.slice(0, MAX_BODY)}… (${text.length} chars)` : text;
};

const statusColor = (status) => (status >= 500 ? color.red : status >= 400 ? color.yellow : status >= 300 ? color.cyan : color.green);

const errorReason = (payload) => {
    if (!payload) return "";
    if (typeof payload === "string") return payload.slice(0, 200);
    const parts = [payload.message, typeof payload.error === "string" && payload.error !== payload.message ? payload.error : null].filter(Boolean);
    return parts.join(" | ").slice(0, 300);
};

// user name inside "Authorization: Bearer <jwt>" (not verified: display only)
const tokenUser = (req) => {
    const h = String(req.headers.authorization || "");
    if (!h.toLowerCase().startsWith("bearer ")) return "";
    try {
        const part = h.slice(7).trim().split(".")[1] || "";
        const json = JSON.parse(Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
        return String(json.un || json.code || "").slice(0, 20);
    } catch (e) {
        return "";
    }
};

export const requestLogger = (req, res, next) => {
    if (!ENABLED) return next();
    // photos and other files served by express.static
    if (/\.[a-z0-9]{2,5}$/i.test(req.path || "")) return next();
    const started = process.hrtime.bigint();

    const originalJson = res.json.bind(res);
    res.json = (payload) => {
        res.locals.logPayload = payload;
        return originalJson(payload);
    };
    const originalSend = res.send.bind(res);
    res.send = (payload) => {
        if (res.locals.logPayload === undefined && typeof payload === "string") res.locals.logPayload = payload;
        return originalSend(payload);
    };

    res.on("finish", () => {
        const status = res.statusCode;
        const path = req.originalUrl.split("?")[0];
        if (path === "/health" && status < 400 && !LOG_HEALTH) return;

        const ms = Number(process.hrtime.bigint() - started) / 1e6;
        const loginName = path.endsWith("/checkAdmin") || path.endsWith("/checkSuperAdmin") || path.endsWith("/login")
            ? req.body && (req.body.UserName || req.body.username)
            : "";
        const user = tokenUser(req) || (loginName ? `(${String(loginName).slice(0, 18)})` : "-");
        const failed = status >= 400;

        let line =
            `${color.dim(`[${timestamp()}]`)} ${color.magenta(req.method.padEnd(6))} ${path.padEnd(44)} ` +
            `${statusColor(status)(String(status))} ${color.dim(`${ms.toFixed(0).padStart(5)}ms`)}  ${String(req.stateCode || "-").padEnd(3)} ${user.padEnd(12)}`;
        if (failed) line += ` ${statusColor(status)(errorReason(res.locals.logPayload))}`;
        console.log(line);

        if (LOG_BODY === "all" || (LOG_BODY === "errors" && failed)) {
            const body = safeBody(req.body);
            if (body) console.log(color.dim(`     body: ${body}`));
        }
    });

    next();
};
