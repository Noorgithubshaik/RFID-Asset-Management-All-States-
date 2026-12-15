// Operations overview for the dashboard (ported from "rfid-tracking-system new"'s dashboard,
// rebuilt on this app's tables):
//
//   GET /dashboardRoutes/getOperationsSummary?season=KMS-26&days=30
//
//   kpis          CMR transactions, bags, quintals, completed / pending, tags in transit, closed cycles
//   registrations RFID tags and tag boxes created per day (last `days` days)
//   packing       tag boxes packed / first assigned per week (last 8 weeks)
//   stageStock    where the active tags are now (department ... fair price shop, not issued)
//   cycleStatus   in circulation / not issued / inactive
//   topMills      bags sent to godowns per rice mill (top 8)
//   seasonSplit   CMR bags and trips per season
//   recentCmr     latest 8 CMR transactions with mill and godown names
//
// `season` limits the CMR and in-transit figures; tags and boxes have no season.
// Every query is limited to the request's state (stateSql). Names are looked up in a
// second query instead of a SQL join: the code columns use different collations.
import { QueryTypes } from "sequelize";
import { db } from "../config/database.js";
import { stateSql } from "../config/stateContext.js";
import { stageCase, locationCase, boxStageCase, CHAIN, MOVING_FROM_SQL, normParty } from "../config/tagStage.js";
import { hasPushColumns } from "../config/tagPushColumns.js";
import { partyNames, nameOf, OPEN_LOAD } from "./TagTrackingController.js";

const RANGES = [7, 14, 30, 90];
const WEEKS = 8;
const TOP = 8;

const q = (sql, replacements = {}) => db.query(sql, { replacements, type: QueryTypes.SELECT });
const num = (v) => Number(v) || 0;
const pad2 = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

// the dates in these tables are IST clock time, and the server runs on IST
const startOfToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
};

// code -> name for the given table (pcc_code / pcc_name)
const namesFor = async (table, codes) => {
    const list = [...new Set(codes.filter((c) => c !== null && c !== undefined && c !== "").map(String))];
    if (!list.length) return new Map();
    const rows = await q(`SELECT pcc_code, pcc_name FROM ${table} WHERE pcc_code IN (:list) AND ${stateSql()}`, { list });
    return new Map(rows.map((r) => [String(r.pcc_code), r.pcc_name]));
};

export const getOperationsSummary = async (req, res) => {
    try {
        const askedDays = parseInt(req.query.days, 10);
        const days = RANGES.includes(askedDays) ? askedDays : 30;
        const season = String(req.query.season || "").trim().slice(0, 20);
        const seasonCmr = season ? "AND season = :season" : "";
        const seasonHist = season ? "AND Season = :season" : "";
        const r = { season };

        const today = startOfToday();
        const fromDay = new Date(today);
        fromDay.setDate(fromDay.getDate() - (days - 1));
        // packing weeks start on Monday
        const thisMonday = new Date(today);
        thisMonday.setDate(thisMonday.getDate() - ((thisMonday.getDay() + 6) % 7));
        const fromWeek = new Date(thisMonday);
        fromWeek.setDate(fromWeek.getDate() - 7 * (WEEKS - 1));

        const [
            cmrSeasons, histSeasons, cmr, transit, cycles,
            tagDays, boxDays, boxRows, stage, mills, seasons, recent,
        ] = await Promise.all([
            q(`SELECT DISTINCT season FROM mill_godown_details WHERE ${stateSql()} AND season IS NOT NULL AND season <> ''`),
            q(`SELECT DISTINCT Season FROM tagsassignedhistory WHERE ${stateSql()} AND Season IS NOT NULL AND Season <> ''`),
            q(`SELECT COUNT(*) trips, COALESCE(SUM(no_of_bags), 0) bags, COALESCE(SUM(quantity_quintals), 0) quintals,
                      COALESCE(SUM(status = '1'), 0) completed
               FROM mill_godown_details WHERE ${stateSql()} ${seasonCmr}`, { season }),
            // loaded at a rice mill / godown / MLS point and not unloaded yet
            q(`SELECT COUNT(DISTINCT InternalID1) tags FROM tagsassignedhistory
               WHERE ${stateSql()} AND ${OPEN_LOAD} ${seasonHist}`, { season }),
            q(`SELECT (SELECT COUNT(*) FROM cycleclose WHERE ${stateSql()}) closings,
                      (SELECT COUNT(DISTINCT InternalID1) FROM cycleclosetagshistory WHERE ${stateSql()}) tags`),
            q(`SELECT DATE_FORMAT(CreatedDate, '%Y-%m-%d') d, COUNT(*) n FROM tagsdata
               WHERE ${stateSql()} AND CreatedDate >= :from GROUP BY DATE_FORMAT(CreatedDate, '%Y-%m-%d')`, { from: ymd(fromDay) }),
            q(`SELECT DATE_FORMAT(TagBoxedDate, '%Y-%m-%d') d, COUNT(*) n FROM tagboxs
               WHERE ${stateSql()} AND TagBoxedDate >= :from GROUP BY DATE_FORMAT(TagBoxedDate, '%Y-%m-%d')`, { from: ymd(fromDay) }),
            q(`SELECT DATE_FORMAT(TagBoxedDate, '%Y-%m-%d') packed,
                      DATE_FORMAT(COALESCE(AssinedDeptDate, AssignedRiceMillDate, DateAssignedFCI, DateAssignedMLS, DateAssignedRS), '%Y-%m-%d') assigned
               FROM tagboxs
               WHERE ${stateSql()} AND (TagBoxedDate >= :from
                  OR COALESCE(AssinedDeptDate, AssignedRiceMillDate, DateAssignedFCI, DateAssignedMLS, DateAssignedRS) >= :from)`,
            { from: ymd(fromWeek) }),
            // furthest stage each tag has reached now (config/tagStage.js)
            q(`SELECT ${stageCase()} stage, COUNT(*) n FROM tagsdata WHERE ${stateSql()} GROUP BY stage`),
            q(`SELECT miller_id code, COUNT(*) trips, COALESCE(SUM(no_of_bags), 0) bags
               FROM mill_godown_details WHERE ${stateSql()} ${seasonCmr} AND miller_id IS NOT NULL
               GROUP BY miller_id ORDER BY bags DESC LIMIT ${TOP}`, { season }),
            q(`SELECT season, COUNT(*) trips, COALESCE(SUM(no_of_bags), 0) bags
               FROM mill_godown_details WHERE ${stateSql()} GROUP BY season ORDER BY season`),
            q(`SELECT id, cmr_transaction_id, season, miller_id, godown_id, vehicle_no, no_of_bags, quantity_quintals,
                      uan_number, status, DATE_FORMAT(modified_date, '%Y-%m-%d %H:%i:%s') modified_date
               FROM mill_godown_details WHERE ${stateSql()} ${seasonCmr}
               ORDER BY modified_date DESC, id DESC LIMIT 8`, { season }),
        ]);

        r.seasons = [...new Set([...cmrSeasons.map((s) => s.season), ...histSeasons.map((s) => s.Season)])].sort().reverse();
        r.days = days;

        const c = cmr[0] || {};
        r.kpis = {
            cmrTrips: num(c.trips),
            cmrBags: num(c.bags),
            cmrQuintals: Math.round(num(c.quintals) * 100) / 100,
            cmrCompleted: num(c.completed),
            cmrPending: num(c.trips) - num(c.completed),
            tagsInTransit: num(transit[0]?.tags),
            cycleClosings: num(cycles[0]?.closings),
            cycleClosedTags: num(cycles[0]?.tags),
        };

        // one point per day, zero-filled
        const tagMap = new Map(tagDays.map((x) => [String(x.d).slice(0, 10), num(x.n)]));
        const boxMap = new Map(boxDays.map((x) => [String(x.d).slice(0, 10), num(x.n)]));
        r.registrations = [];
        for (let i = 0; i < days; i++) {
            const d = new Date(fromDay);
            d.setDate(d.getDate() + i);
            const key = ymd(d);
            r.registrations.push({ day: key, tags: tagMap.get(key) || 0, boxes: boxMap.get(key) || 0 });
        }

        // weeks (Monday) -> packed / first assigned
        const weekOf = (s) => {
            if (!s) return null;
            const [y, m, dd] = s.split("-").map(Number);
            const d = new Date(y, m - 1, dd);
            d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
            return ymd(d);
        };
        r.packing = [];
        const weekIndex = new Map();
        for (let i = 0; i < WEEKS; i++) {
            const d = new Date(fromWeek);
            d.setDate(d.getDate() + 7 * i);
            weekIndex.set(ymd(d), r.packing.length);
            r.packing.push({ week: ymd(d), packed: 0, assigned: 0 });
        }
        boxRows.forEach((b) => {
            const p = weekIndex.get(weekOf(b.packed));
            if (p !== undefined) r.packing[p].packed += 1;
            const a = weekIndex.get(weekOf(b.assigned));
            if (a !== undefined) r.packing[a].assigned += 1;
        });

        const s = Object.fromEntries(stage.map((x) => [x.stage, num(x.n)]));
        r.stageStock = CHAIN.map((st) => ({ stage: st.key, label: st.label, tags: s[st.key] || 0 }));
        const inCirculation = r.stageStock.reduce((t, x) => t + x.tags, 0);
        r.cycleStatus = { inCirculation, notIssued: s.notissued || 0, inactive: s.inactive || 0 };

        const [millNames, godownNames] = await Promise.all([
            namesFor("rice_mills", [...mills.map((m) => m.code), ...recent.map((x) => x.miller_id)]),
            namesFor("godown", recent.map((x) => x.godown_id)),
        ]);
        r.topMills = mills.map((m) => ({ code: String(m.code), name: millNames.get(String(m.code)) || "", trips: num(m.trips), bags: num(m.bags) }));
        r.seasonSplit = seasons.map((x) => ({ season: x.season || "(none)", trips: num(x.trips), bags: num(x.bags) }));
        r.recentCmr = recent.map((x) => ({
            id: x.id,
            cmr: x.cmr_transaction_id,
            season: x.season,
            uan: x.uan_number,
            millCode: x.miller_id === null ? "" : String(x.miller_id),
            millName: millNames.get(String(x.miller_id)) || "",
            godownCode: x.godown_id === null ? "" : String(x.godown_id),
            godownName: godownNames.get(String(x.godown_id)) || "",
            vehicle: x.vehicle_no,
            bags: num(x.no_of_bags),
            quintals: num(x.quantity_quintals),
            date: x.modified_date,
            status: String(x.status) === "1" ? "Completed" : "Pending",
        }));

        return res.json({ success: true, ...r });
    } catch (error) {
        console.error("getOperationsSummary error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the operations overview" });
    }
};

// =====================================================================
// GET /dashboardRoutes/getOverview?season=KMS-26      (the main dashboard)
//
// Every tag count uses ONE rule - where the tag is now (config/tagStage.js, the same as
// Inventory and RFID Tracking) - so the numbers on the page agree with each other.
//   kpis      total tags, in circulation, in transit, open trucks, short receipts, pending UANs
//   flow      per stage: tags and boxes held, locations holding tags, tags on the way to the next stage
//   locations per type: total, enabled, holding tags now
//   dispatch  our own dispatches per leg and status, the latest 5
//   alerts    things to act on, each with the page that deals with it
// `season` limits dispatches, pending UANs and in-transit loads (tags have no season).
// =====================================================================
const STALE_TRANSIT_DAYS = 3;
const STALE_LOADING_DAYS = 2;
const LOCATION_TABLES = {
    DEPT: { table: "department", id: "DeptID", status: "status" },
    RM: { table: "rice_mills", id: "pcc_code", status: "status" },
    GD: { table: "godown", id: "pcc_code", status: "status" },
    ML: { table: "mls_point", id: "pcc_code", status: "status" },
    FPS: { table: "fair_price_shops", id: "pcc_code", status: "status" },
};
const NEXT_STAGE = { ricemill: "godown", godown: "mls", mls: "fps" };
const STAGE_OF_FROM = { RM: "ricemill", GD: "godown", ML: "mls" };

const tableExists = async (names) => {
    const [r] = await q("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (:names)", { names });
    return num(r.n) === names.length;
};

export const getOverview = async (req, res) => {
    try {
        const season = String(req.query.season || "").trim().slice(0, 20);
        const seasonHist = season ? "AND Season = :season" : "";
        const seasonCol = season ? "AND season = :season" : "";
        const [hasDispatch, hasPush] = await Promise.all([tableExists(["dispatches", "dispatch_tags"]), hasPushColumns()]);

        const [
            tagStages, boxStages, holding, transit, staleTransit,
            millUan, godownUan, fpsUan, pushFailed, ...locCounts
        ] = await Promise.all([
            q(`SELECT ${stageCase()} stage, COUNT(*) n FROM tagsdata WHERE ${stateSql()} GROUP BY stage`),
            q(`SELECT ${boxStageCase()} stage, COUNT(*) n FROM tagboxs WHERE ${stateSql()} GROUP BY stage`),
            q(`SELECT stage, COUNT(DISTINCT loc) n FROM (SELECT ${stageCase()} stage, ${locationCase()} loc FROM tagsdata WHERE ${stateSql()}) t
               WHERE loc IS NOT NULL GROUP BY stage`),
            q(`SELECT FromPartyType f, COUNT(DISTINCT InternalID1) n FROM tagsassignedhistory
               WHERE ${stateSql()} AND ${OPEN_LOAD} ${seasonHist}
               GROUP BY FromPartyType`, { season }),
            q(`SELECT COUNT(DISTINCT InternalID1) n FROM tagsassignedhistory
               WHERE ${stateSql()} AND ${OPEN_LOAD}
                 AND LoadDateTime < UTC_TIMESTAMP() - INTERVAL ${STALE_TRANSIT_DAYS} DAY ${seasonHist}`, { season }),
            q(`SELECT COUNT(*) n, COALESCE(SUM(total), 0) bags FROM millpendinguanno WHERE ${stateSql()} AND NOT (status <=> '1') ${seasonCol}`, { season }),
            q(`SELECT COUNT(*) n, COALESCE(SUM(no_bags), 0) bags FROM godownpendinguanno WHERE ${stateSql()} AND NOT (status <=> '1') ${seasonCol}`, { season }),
            q(`SELECT COUNT(*) n, COALESCE(SUM(no_bags), 0) bags FROM fpspendinguanno WHERE ${stateSql()} AND NOT (status <=> '1') ${seasonCol}`, { season }),
            hasPush ? q(`SELECT COUNT(*) n FROM tagsdata WHERE ${stateSql()} AND push_status = '0'`) : [{ n: 0 }],
            ...Object.values(LOCATION_TABLES).map((t) =>
                q(`SELECT COUNT(*) total, COALESCE(SUM(${t.status} IS NULL OR ${t.status} = '1'), 0) enabled FROM ${t.table} WHERE ${stateSql()}`)),
        ]);

        const tags = Object.fromEntries(tagStages.map((r) => [r.stage, num(r.n)]));
        const boxes = Object.fromEntries(boxStages.map((r) => [r.stage, num(r.n)]));
        const holdingBy = Object.fromEntries(holding.map((r) => [r.stage, num(r.n)]));
        const transitBy = {};
        transit.forEach((r) => {
            const st = STAGE_OF_FROM[normParty(r.f)];
            if (st) transitBy[st] = (transitBy[st] || 0) + num(r.n);
        });
        const totalTags = Object.values(tags).reduce((a, b) => a + b, 0);
        const inCirculation = CHAIN.reduce((a, s) => a + (tags[s.key] || 0), 0);
        const inTransit = Object.values(transitBy).reduce((a, b) => a + b, 0);

        // ---- our own dispatches ----
        let dispatch = { ready: hasDispatch, legs: [], latest: [], open: 0, short: 0, missingTags: 0, staleTransit: 0, staleLoading: 0 };
        if (hasDispatch) {
            const dSeason = season ? "AND Season = :season" : "";
            const [byLeg, [shortRow], [stale], [loading], latest] = await Promise.all([
                q(`SELECT Leg, Status, COUNT(*) n FROM dispatches WHERE ${stateSql()} ${dSeason} GROUP BY Leg, Status`, { season }),
                q(`SELECT COUNT(*) n, COALESCE(SUM(TagsLoaded - TagsReceived), 0) missing FROM dispatches WHERE ${stateSql()} AND Status = 'Received Short' ${dSeason}`, { season }),
                q(`SELECT COUNT(*) n FROM dispatches WHERE ${stateSql()} AND Status = 'In Transit' AND DispatchedOn < NOW() - INTERVAL ${STALE_TRANSIT_DAYS} DAY ${dSeason}`, { season }),
                q(`SELECT COUNT(*) n FROM dispatches WHERE ${stateSql()} AND Status = 'Created' AND CreatedOn < NOW() - INTERVAL ${STALE_LOADING_DAYS} DAY ${dSeason}`, { season }),
                q(`SELECT DispatchID, DispatchNo, UanNo, Leg, FromPartyType, FromCode, ToPartyType, ToCode, VehicleNo, ExpectedBags, TagsLoaded, TagsReceived, Status,
                          DATE_FORMAT(COALESCE(ReceivedOn, DispatchedOn, CreatedOn), '%Y-%m-%d %H:%i:%s') at
                   FROM dispatches WHERE ${stateSql()} ${dSeason} ORDER BY DispatchID DESC LIMIT 5`, { season }),
            ]);
            const LEGS = [
                { key: "RM_GD", label: "Rice mill → Godown (CMR)" },
                { key: "GD_ML", label: "Godown → MLS point" },
                { key: "ML_FPS", label: "MLS point → Fair price shop" },
            ];
            const cell = (leg, status) => byLeg.filter((r) => r.Leg === leg && r.Status === status).reduce((a, r) => a + num(r.n), 0);
            const names = await partyNames(latest.flatMap((d) => [{ party: d.FromPartyType, code: d.FromCode }, { party: d.ToPartyType, code: d.ToCode }]));
            dispatch = {
                ready: true,
                legs: LEGS.map((l) => ({
                    ...l,
                    created: cell(l.key, "Created"), inTransit: cell(l.key, "In Transit"),
                    received: cell(l.key, "Received"), short: cell(l.key, "Received Short"),
                })),
                open: byLeg.filter((r) => r.Status === "Created" || r.Status === "In Transit").reduce((a, r) => a + num(r.n), 0),
                short: num(shortRow.n), missingTags: num(shortRow.missing),
                staleTransit: num(stale.n), staleLoading: num(loading.n),
                latest: latest.map((d) => ({
                    ...d,
                    fromName: nameOf(names, d.FromPartyType, d.FromCode),
                    toName: nameOf(names, d.ToPartyType, d.ToCode),
                })),
            };
        }

        const pending = {
            mill: { count: num(millUan[0]?.n), bags: num(millUan[0]?.bags) },
            godown: { count: num(godownUan[0]?.n), bags: num(godownUan[0]?.bags) },
            fps: { count: num(fpsUan[0]?.n), bags: num(fpsUan[0]?.bags) },
        };
        const pendingCount = pending.mill.count + pending.godown.count + pending.fps.count;
        const pendingBags = pending.mill.bags + pending.godown.bags + pending.fps.bags;

        const locTypes = Object.keys(LOCATION_TABLES);
        const stageOfType = { DEPT: "dept", RM: "ricemill", GD: "godown", ML: "mls", FPS: "fps" };
        const locations = locTypes.map((type, i) => ({
            type, stage: stageOfType[type],
            total: num(locCounts[i][0]?.total), enabled: num(locCounts[i][0]?.enabled),
            holding: holdingBy[stageOfType[type]] || 0,
        }));

        // ---- location distribution summary (per location type) ----
        // stock   = tags held there now (never negative: it is counted, not received - dispatched)
        // received / dispatched = movements in tagsassignedhistory (season filter applies)
        // inTransitIn = loaded towards this type, not unloaded yet
        // pending = our dispatches: arriving here (In Transit) + being loaded here (Created)
        const TYPE_ALIASES = { DEPT: ["DEPT"], RM: ["RM"], GD: ["GD"], ML: ["ML", "MS"], FPS: ["FPS", "FP"] };
        const typeOf = (p) => Object.keys(TYPE_ALIASES).find((t) => TYPE_ALIASES[t].includes(p));
        const [recvRows, sentRows, inRows, seasonRecv, seasonSent, pendIn, pendOut] = await Promise.all([
            // (same rule as Location-wise Stock: only movements with a location code)
            q(`SELECT ToPartyType p, COUNT(*) n FROM tagsassignedhistory WHERE ${stateSql()} AND UnLoadDateTime IS NOT NULL AND ToPartyType IS NOT NULL AND ToCode IS NOT NULL ${seasonHist} GROUP BY ToPartyType`, { season }),
            q(`SELECT FromPartyType p, COUNT(*) n FROM tagsassignedhistory WHERE ${stateSql()} AND LoadDateTime IS NOT NULL AND FromPartyType IS NOT NULL AND FromPartyType <> '' AND FromCode IS NOT NULL ${seasonHist} GROUP BY FromPartyType`, { season }),
            q(`SELECT ToPartyType p, COUNT(DISTINCT InternalID1) n FROM tagsassignedhistory WHERE ${stateSql()} AND ${OPEN_LOAD}
               AND ToPartyType IS NOT NULL ${seasonHist} GROUP BY ToPartyType`, { season }),
            q(`SELECT COALESCE(NULLIF(Season, ''), '(no season)') s, ToPartyType p, COUNT(*) n FROM tagsassignedhistory
               WHERE ${stateSql()} AND UnLoadDateTime IS NOT NULL AND ToPartyType IS NOT NULL AND ToCode IS NOT NULL GROUP BY s, ToPartyType`),
            q(`SELECT COALESCE(NULLIF(Season, ''), '(no season)') s, FromPartyType p, COUNT(*) n FROM tagsassignedhistory
               WHERE ${stateSql()} AND LoadDateTime IS NOT NULL AND FromPartyType IS NOT NULL AND FromPartyType <> '' AND FromCode IS NOT NULL GROUP BY s, FromPartyType`),
            hasDispatch ? q(`SELECT ToPartyType p, COUNT(*) n FROM dispatches WHERE ${stateSql()} AND Status = 'In Transit' ${season ? "AND Season = :season" : ""} GROUP BY ToPartyType`, { season }) : [],
            hasDispatch ? q(`SELECT FromPartyType p, COUNT(*) n FROM dispatches WHERE ${stateSql()} AND Status = 'Created' ${season ? "AND Season = :season" : ""} GROUP BY FromPartyType`, { season }) : [],
        ]);
        const byType = (rows) => {
            const m = {};
            rows.forEach((r) => { const t = typeOf(r.p); if (t) m[t] = (m[t] || 0) + num(r.n); });
            return m;
        };
        const recv = byType(recvRows), sent = byType(sentRows), incoming = byType(inRows), pIn = byType(pendIn), pOut = byType(pendOut);
        const locationSummary = locTypes.map((type, i) => {
            const stage = stageOfType[type];
            return {
                type, stage,
                stock: tags[stage] || 0,
                boxes: boxes[stage] || 0,
                activeLocations: holdingBy[stage] || 0,
                totalLocations: num(locCounts[i][0]?.total),
                enabledLocations: num(locCounts[i][0]?.enabled),
                received: recv[type] || 0,
                dispatched: sent[type] || 0,
                inTransitIn: incoming[type] || 0,
                pendingIn: pIn[type] || 0,
                pendingOut: pOut[type] || 0,
            };
        });
        // season-wise: received / dispatched per season and location type (not limited by the season filter)
        const seasonMap = new Map();
        const addSeason = (rows, key) => rows.forEach((r) => {
            const t = typeOf(r.p);
            if (!t) return;
            const row = seasonMap.get(r.s) || { season: r.s, types: Object.fromEntries(locTypes.map((x) => [x, { received: 0, dispatched: 0 }])) };
            row.types[t][key] += num(r.n);
            seasonMap.set(r.s, row);
        });
        addSeason(seasonRecv, "received");
        addSeason(seasonSent, "dispatched");
        const seasonWise = [...seasonMap.values()].sort((a, b) => (a.season === "(no season)") - (b.season === "(no season)") || String(b.season).localeCompare(String(a.season)));

        const flow = CHAIN.map((s) => ({
            stage: s.key, label: s.label,
            tags: tags[s.key] || 0, boxes: boxes[s.key] || 0,
            locations: holdingBy[s.key] || 0,
            // tags loaded here and not unloaded yet at the next stage
            toNext: NEXT_STAGE[s.key] ? transitBy[s.key] || 0 : null,
        }));

        // ---- things to act on (most serious first); `perm` = permission needed for the link ----
        const alerts = [];
        const add = (level, title, detail, link, perm) => alerts.push({ level, title, detail, link, perm });
        if (dispatch.short) add("danger", `${dispatch.short} dispatch${dispatch.short === 1 ? "" : "es"} received short`, `${dispatch.missingTags} tag${dispatch.missingTags === 1 ? "" : "s"} did not arrive`, "/oemdispatches", "Dispatch");
        if (dispatch.staleTransit) add("danger", `${dispatch.staleTransit} truck${dispatch.staleTransit === 1 ? "" : "s"} in transit for more than ${STALE_TRANSIT_DAYS} days`, "Not received at the destination yet", "/oemdispatches", "Dispatch");
        if (num(staleTransit[0]?.n)) add("warning", `${num(staleTransit[0].n)} tag${num(staleTransit[0].n) === 1 ? "" : "s"} loaded more than ${STALE_TRANSIT_DAYS} days ago and not unloaded`, "Check them in Active Cycles (In transit)", "/oemactivecycles", "RFIDLifecycle");
        if (tags.inactive) add("warning", `${tags.inactive} inactive / damaged tag${tags.inactive === 1 ? "" : "s"}`, "Replace or re-enable them", "/oemdamagedtags", "DamagedTags");
        if (num(pushFailed[0]?.n)) add("warning", `${num(pushFailed[0].n)} tag${num(pushFailed[0].n) === 1 ? "" : "s"} failed the TCS push`, "See RFID Stock (push failed)", "/oemrfidstock", "Inventory");
        if (dispatch.staleLoading) add("info", `${dispatch.staleLoading} dispatch${dispatch.staleLoading === 1 ? "" : "es"} being loaded for more than ${STALE_LOADING_DAYS} days`, "Dispatch or cancel them", "/oemdispatches", "Dispatch");
        if (pendingCount) add("info", `${pendingCount} pending UAN${pendingCount === 1 ? "" : "s"}`, `${pendingBags.toLocaleString("en-IN")} bags waiting for tags`, "/oempendinguans", "PendingUAN");
        if (tags.notissued) add("info", `${tags.notissued} tag${tags.notissued === 1 ? "" : "s"} not issued yet`, "Assign their tag boxes to a department", "/oemtagsassigndept", "AssignDept");

        return res.json({
            success: true,
            season: season || null,
            kpis: {
                totalTags, activeTags: totalTags - (tags.inactive || 0), notIssued: tags.notissued || 0, inactive: tags.inactive || 0,
                inCirculation, inTransit,
                openTrucks: dispatch.open, shortReceipts: dispatch.short, missingTags: dispatch.missingTags,
                pendingUans: pendingCount, pendingBags,
                totalBoxes: Object.values(boxes).reduce((a, b) => a + b, 0),
            },
            flow, locations, locationSummary, seasonWise, dispatch, pending, alerts,
        });
    } catch (error) {
        console.error("getOverview error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the dashboard" });
    }
};
