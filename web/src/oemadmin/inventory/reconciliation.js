import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { PageShell, Card, Stat, apiUrl, fmtNum, fmtClock } from "../../common/TagJourney.js";
import ServerTable, { esc, mono, numCell, badge, btn } from "../../common/ServerTable.js";

// =====================================================================
// Inventory Reconciliation (ported from "rfid-tracking-system new"): bags on paper
// against tags recorded. One tag = one bag.
//   CMR      : bags of each rice mill -> godown load (mill_godown_details) vs the tags moved
//              on that CMR transaction (tagsassignedhistory)
//   Mill UAN : bags of each UAN pulled for a rice mill (millpendinguanno) vs the tags
//              carrying that UAN (tagsdata.RMFCIUan)
// API: POST /inventoryRoutes/reconciliation, GET /masterRoutes/seasons/active
// =====================================================================

const STATUS_TONE = { Matched: "green", Short: "orange", Excess: "violet", "No tags": "red" };
const STATUSES = ["Matched", "Short", "Excess", "No tags"];
const party = (p) => (p && (p.code || p.name) ? `${esc(p.name || "")}${p.name ? " " : ""}<span class="tj-muted">(${esc(p.code)})</span>` : '<span class="tj-muted">–</span>');
const diff = (v) => (v === 0 ? "0" : `<b style="color:${v < 0 ? "#b54708" : "#5925dc"}">${v > 0 ? "+" : ""}${esc(Number(v).toLocaleString("en-IN"))}</b>`);

const DISPATCH_TONE = { Created: "gray", "In Transit": "orange", Received: "green", "Received Short": "red" };
const COLUMNS = {
  dispatch: [
    { data: "id", render: (v, t, r) => `<b>${mono(v)}</b><div class="tj-muted">UAN ${esc(r.uan)}</div>` },
    { data: "season", render: (v) => esc(v || "–") },
    { data: "from", render: (p) => `${party(p)}<div class="tj-muted">${esc(p?.label || "")}</div>` },
    { data: "to", render: (p) => `${party(p)}<div class="tj-muted">${esc(p?.label || "")}</div>` },
    { data: "vehicle", render: (v) => esc(v || "–") },
    { data: "date", render: (v) => esc(fmtClock(v)) },
    { data: "uanStatus", render: (v) => badge(v, DISPATCH_TONE[v] || "gray") },
    { data: "bags", render: numCell },
    { data: "loaded", render: numCell },
    { data: "received", render: (v, t, r) => (["Received", "Received Short"].includes(r.uanStatus) ? `${numCell(v)}${r.missing ? ` <span class="tj-badge red">${esc(r.missing)} missing</span>` : ""}` : '<span class="tj-muted">–</span>') },
    { data: "difference", render: diff },
    { data: "status", render: (v) => badge(v, STATUS_TONE[v] || "gray") },
    { data: null, render: () => btn("open", "Open", "fa-folder-open") },
  ],
  cmr: [
    { data: "id", render: mono },
    { data: "uan", render: mono },
    { data: "season", render: (v) => esc(v || "–") },
    { data: "from", render: party },
    { data: "to", render: party },
    { data: "vehicle", render: (v) => esc(v || "–") },
    { data: "date", render: (v) => esc(fmtClock(v)) },
    { data: "bags", render: numCell },
    { data: "tags", render: numCell },
    { data: "difference", render: diff },
    { data: "status", render: (v) => badge(v, STATUS_TONE[v] || "gray") },
    { data: null, render: (v, t, r) => (r.tags ? btn("track", "Tags", "fa-map-marker-alt") : "") },
  ],
  uan: [
    { data: "uan", render: mono },
    { data: "season", render: (v) => esc(v || "–") },
    { data: "from", render: party },
    { data: "date", render: (v) => esc(fmtClock(v)) },
    { data: "uanStatus", render: (v) => badge(v, v === "Completed" ? "green" : "orange") },
    { data: "bags", render: numCell },
    { data: "tags", render: numCell },
    { data: "difference", render: diff },
    { data: "status", render: (v) => badge(v, STATUS_TONE[v] || "gray") },
    { data: null, render: (v, t, r) => (r.tags ? btn("track", "Tags", "fa-map-marker-alt") : "") },
  ],
};
const HEADERS = {
  dispatch: ["Dispatch / UAN", "Season", "From", "To", "Vehicle", "Date", "Dispatch status", "Bags", "Tags loaded", "Tags received", "Difference", "Result", "Action"],
  cmr: ["CMR transaction", "UAN", "Season", "From (rice mill)", "To (godown)", "Vehicle", "Date", "Bags", "Tags", "Difference", "Result", "Action"],
  uan: ["UAN", "Season", "Rice mill", "Pulled on", "UAN status", "Bags", "Tags", "Difference", "Result", "Action"],
};

function Reconciliation() {
  const navigate = useNavigate();
  const [kind, setKind] = useState("dispatch");
  const [season, setSeason] = useState("");
  const [status, setStatus] = useState("");
  const [seasons, setSeasons] = useState([]);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    axios.get(apiUrl("masterRoutes/seasons/active")).then((r) => setSeasons(r.data?.seasons || [])).catch(() => setSeasons([]));
  }, []);

  const counts = info?.counts || {};
  const totals = info?.totals || {};
  return (
    <PageShell title="Inventory Reconciliation" crumb="Inventory Management"
      subtitle="Bags on paper against tags recorded (one tag is one bag). Short = fewer tags than bags, excess = more.">
      <div className="tj-tabs" role="tablist">
        <button type="button" className={kind === "dispatch" ? "on" : ""} onClick={() => { setKind("dispatch"); setStatus(""); }}>Dispatches (our CMR / UAN)</button>
        <button type="button" className={kind === "cmr" ? "on" : ""} onClick={() => { setKind("cmr"); setStatus(""); }}>Imported CMR transactions</button>
        <button type="button" className={kind === "uan" ? "on" : ""} onClick={() => { setKind("uan"); setStatus(""); }}>Imported mill UANs</button>
      </div>

      <div className="tj-stats">
        <Stat icon="fa-balance-scale" color="#1a4f9c" soft="#eef4ff" value={info ? info.recordsTotal : null} label={{ dispatch: "Dispatches", cmr: "CMR transactions", uan: "UANs" }[kind]}
          hint={info ? `${fmtNum(totals.bags)} bags · ${fmtNum(totals.tags)} tags` : ""} onClick={() => setStatus("")} on={!status} />
        {STATUSES.map((s) => (
          <Stat key={s} icon={s === "Matched" ? "fa-check" : s === "No tags" ? "fa-times" : s === "Short" ? "fa-arrow-down" : "fa-arrow-up"}
            color={{ Matched: "#067647", Short: "#b54708", Excess: "#5925dc", "No tags": "#b42318" }[s]}
            soft={{ Matched: "#ecfdf3", Short: "#fff4ed", Excess: "#f4f3ff", "No tags": "#fef3f2" }[s]}
            value={info ? counts[s] || 0 : null} label={s} hint="Click to list" onClick={() => setStatus(status === s ? "" : s)} on={status === s} />
        ))}
      </div>

      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <Card
        title={{ dispatch: "Dispatches: bags vs tags loaded / received", cmr: "Imported CMR transactions: bags vs tags", uan: "Imported mill UANs: bags vs tags" }[kind]}
        subtitle={info ? `${fmtNum(info.recordsFiltered)} rows` : "Loading…"}
        actions={
          <select className="form-select form-select-sm" style={{ width: "auto" }} value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season">
            <option value="">All seasons</option>
            {seasons.map((s) => <option key={s.SeasonCode} value={s.SeasonCode}>{s.SeasonCode}{s.IsCurrent === "1" ? " (current)" : ""}</option>)}
          </select>
        }
      >
        <ServerTable
          key={kind}
          url={apiUrl("inventoryRoutes/reconciliation")}
          headers={HEADERS[kind]}
          columns={COLUMNS[kind]}
          filters={{ Kind: kind, Season: season, Status: status }}
          sortable={["date", "bags", "tags", "difference"]}
          defaultSort={["date", "desc"]}
          searchPlaceholder="CMR, UAN, vehicle, mill or godown"
          emptyText="Nothing to reconcile"
          onData={setInfo}
          onError={setError}
          onAction={(act, row) => {
            if (act === "open") navigate(`/oemdispatch?id=${row.dispatchId}`);
            if (act === "track") navigate(`/oemrfidtracking?q=${encodeURIComponent(kind === "cmr" ? row.id : row.uan)}`);
          }}
        />
      </Card>
    </PageShell>
  );
}

export default Reconciliation;
