import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { PageShell, Card, Stat, apiUrl, apiError, fmtNum, fmtClock } from "../../common/TagJourney.js";
import ServerTable, { esc, mono, numCell, badge, btn } from "../../common/ServerTable.js";

// =====================================================================
// Box Stock (ported from "rfid-tracking-system new"): every tag box with where it is
// now and how many of its tags are active.
// API: GET /inventoryRoutes/boxStockSummary, POST /inventoryRoutes/boxStock
// =====================================================================

const STAGE_ICONS = { unassigned: "fa-box-open", dept: "fa-building", ricemill: "fa-industry", godown: "fa-warehouse", mls: "fa-map-marker-alt", fps: "fa-store" };

const COLUMNS = [
  { data: "box", render: (v) => `<b>${mono(v)}</b>` },
  { data: "packed", render: (v) => esc(fmtClock(v)) },
  { data: "stageLabel", render: (v, t, r) => `${badge(v, r.stage === "unassigned" ? "gray" : "blue")}${r.locationCode ? `<div class="tj-muted">${esc(r.locationName || "")}${r.locationName ? " " : ""}(${esc(r.locationCode)})</div>` : ""}` },
  { data: "tagsCount", render: numCell },
  { data: "tagsInBox", render: numCell },
  { data: "activeTags", render: (v, t, r) => `${numCell(v)}${r.tagsInBox && v < r.tagsInBox ? ` <span class="tj-badge red">${esc(r.tagsInBox - v)} inactive</span>` : ""}` },
  { data: "lastMove", render: (v) => esc(fmtClock(v)) },
  { data: null, render: (v, t, r) => (r.tagsInBox ? btn("tags", "Tags", "fa-tags") : "") },
];
const HEADERS = ["Tag box", "Packed", "Where now", "Tags (box count)", "Tags in box now", "Active tags", "Last assignment", "Action"];

function BoxStock() {
  const navigate = useNavigate();
  const [stage, setStage] = useState("");
  const [fill, setFill] = useState("");
  const [summary, setSummary] = useState(null);
  const [count, setCount] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    axios.get(apiUrl("inventoryRoutes/boxStockSummary")).then((r) => setSummary(r.data)).catch((e) => setError(apiError(e, "Unable to load the summary.")));
  }, []);

  const s = summary || {};
  return (
    <PageShell title="Box Stock" crumb="Inventory Management" subtitle="Every tag box: where it is now and how many of its tags are active.">
      <div className="tj-stats">
        <Stat icon="fa-boxes" color="#1a4f9c" soft="#eef4ff" value={summary ? s.boxes : null} label="Tag boxes"
          hint={summary ? `${fmtNum(s.tags)} tags${s.maxPerBox ? ` · up to ${fmtNum(s.maxPerBox)} per box` : ""}` : ""}
          onClick={() => { setStage(""); setFill(""); }} on={!stage && !fill} />
        <Stat icon="fa-percentage" color="#b54708" soft="#fff4ed" value={summary ? s.fillPct : null} label="Box fill (%)" hint="Tags against box capacity" />
        <Stat icon="fa-box-open" color="#b42318" soft="#fef3f2" value={summary ? s.empty : null} label="Empty boxes" hint="Click to list"
          onClick={() => setFill(fill === "empty" ? "" : "empty")} on={fill === "empty"} />
      </div>
      <div className="tj-stats">
        {(s.byStage || []).map((b) => (
          <Stat key={b.stage} icon={STAGE_ICONS[b.stage]} color="#1a4f9c" soft="#eef4ff" value={b.boxes} label={b.label}
            hint={`${fmtNum(b.tags)} tags · click to list`} onClick={() => setStage(stage === b.stage ? "" : b.stage)} on={stage === b.stage} />
        ))}
      </div>

      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <Card
        title="Tag boxes"
        subtitle={count === null ? "Loading…" : `${fmtNum(count)} boxes match · newest packed first`}
        actions={
          <select className="form-select form-select-sm" style={{ width: "auto" }} value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Where now">
            <option value="">Anywhere</option>
            {(s.byStage || []).map((b) => <option key={b.stage} value={b.stage}>{b.label}</option>)}
          </select>
        }
      >
        <ServerTable
          url={apiUrl("inventoryRoutes/boxStock")}
          headers={HEADERS}
          columns={COLUMNS}
          filters={{ Stage: stage, Fill: fill }}
          searchPlaceholder="Box ID or location code"
          emptyText="No tag boxes"
          onData={(json) => setCount(json.recordsFiltered)}
          onError={setError}
          onAction={(act, row) => { if (act === "tags") navigate(`/oemrfidtracking?q=${encodeURIComponent(row.box)}`); }}
        />
      </Card>
    </PageShell>
  );
}

export default BoxStock;
