import React, { useEffect, useState } from "react";
import axios from "axios";
import { useLocation } from "react-router-dom";
import { PageShell, Card, Stat, JourneyModal, apiUrl, apiError, fmtNum, fmtClock, statusTone } from "../../common/TagJourney.js";
import ServerTable, { esc, mono, badge, btn } from "../../common/ServerTable.js";

// =====================================================================
// RFID Stock (ported from "rfid-tracking-system new"): every tag with where it is now,
// its cycle and its TCS push status.
// API: GET /inventoryRoutes/rfidStockSummary, POST /inventoryRoutes/rfidStock
// Opened from Location-wise Stock as /oemrfidstock?stage=ricemill&q=<code>
// =====================================================================

const STAGE_ICONS = { notissued: "fa-tag", dept: "fa-building", ricemill: "fa-industry", godown: "fa-warehouse", mls: "fa-map-marker-alt", fps: "fa-store", inactive: "fa-ban" };

const COLUMNS = [
  { data: "epc", render: mono },
  { data: "qr", render: mono },
  { data: "box", render: mono },
  { data: "cycle", render: (v) => `Cycle ${esc(v)}` },
  { data: "stageLabel", render: (v, t, r) => `<b>${esc(v)}</b>${r.locationCode ? `<div class="tj-muted">${esc(r.locationName || "")}${r.locationName ? " " : ""}(${esc(r.locationCode)})</div>` : ""}` },
  { data: "lastMove", render: (v) => esc(fmtClock(v)) },
  { data: "status", render: (v) => badge(v, statusTone(v)) },
  { data: "push", render: (v) => (v ? `<span title="${esc([v.date, v.message].filter(Boolean).join(" — "))}">${badge(v.ok ? "Pushed" : "Failed", v.ok ? "green" : "red")}</span>` : '<span class="tj-muted">–</span>') },
  { data: null, render: () => btn("view", "View", "fa-eye") },
];
const HEADERS = ["EPC", "QR code", "Tag box", "Cycle", "Where now", "Last movement", "Status", "TCS push", "Action"];

function RfidStock() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const [stage, setStage] = useState(params.get("stage") || "");
  const [cycle, setCycle] = useState("");
  const [push, setPush] = useState("");
  const [summary, setSummary] = useState(null);
  const [count, setCount] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");
  const initialSearch = params.get("q") || "";

  useEffect(() => {
    axios.get(apiUrl("inventoryRoutes/rfidStockSummary")).then((r) => setSummary(r.data)).catch((e) => setError(apiError(e, "Unable to load the summary.")));
  }, []);

  const s = summary || {};
  return (
    <PageShell title="RFID Stock" crumb="Inventory Management" subtitle="Every RFID tag: where it is now, which cycle it is on and whether it was pushed to APSCSCL.">
      <div className="tj-stats">
        <Stat icon="fa-tags" color="#1a4f9c" soft="#eef4ff" value={summary ? s.total : null} label="Total tags" hint="All tags of this state"
          onClick={() => setStage("")} on={!stage} />
        <Stat icon="fa-check-circle" color="#067647" soft="#ecfdf3" value={summary ? s.active : null} label="Active" hint="Status = active" />
        {s.push && <Stat icon="fa-cloud-upload-alt" color="#067647" soft="#ecfdf3" value={s.push.pushed} label="Pushed to APSCSCL" hint={`${fmtNum(s.push.failed)} failed · ${fmtNum(s.push.never)} never`} />}
        {(s.byCycle || []).map((c) => (
          <Stat key={c.cycle} icon="fa-sync-alt" color="#5925dc" soft="#f4f3ff" value={c.tags} label={c.label} hint="Tags on this cycle"
            onClick={() => setCycle(cycle === c.cycle ? "" : c.cycle)} on={cycle === c.cycle} />
        ))}
      </div>
      <div className="tj-stats">
        {(s.byStage || []).map((b) => (
          <Stat key={b.stage} icon={STAGE_ICONS[b.stage]} color={b.stage === "inactive" ? "#b42318" : "#1a4f9c"} soft={b.stage === "inactive" ? "#fef3f2" : "#eef4ff"}
            value={b.tags} label={b.label} hint="Click to list" onClick={() => setStage(stage === b.stage ? "" : b.stage)} on={stage === b.stage} />
        ))}
      </div>

      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <Card
        title="Tags"
        subtitle={count === null ? "Loading…" : `${fmtNum(count)} tags match`}
        actions={
          <div className="d-flex gap-2 flex-wrap">
            <select className="form-select form-select-sm" style={{ width: "auto" }} value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Where now">
              <option value="">Anywhere</option>
              {(s.byStage || []).map((b) => <option key={b.stage} value={b.stage}>{b.label}</option>)}
            </select>
            <select className="form-select form-select-sm" style={{ width: "auto" }} value={cycle} onChange={(e) => setCycle(e.target.value)} aria-label="Cycle">
              <option value="">All cycles</option>
              <option value="1">Cycle 1</option>
              <option value="2">Cycle 2</option>
              <option value="3+">Cycle 3 or later</option>
            </select>
            {s.push && (
              <select className="form-select form-select-sm" style={{ width: "auto" }} value={push} onChange={(e) => setPush(e.target.value)} aria-label="TCS push">
                <option value="">Any push status</option>
                <option value="1">Pushed</option>
                <option value="0">Push failed</option>
                <option value="none">Never pushed</option>
              </select>
            )}
          </div>
        }
      >
        <ServerTable
          key={location.search}
          url={apiUrl("inventoryRoutes/rfidStock")}
          headers={HEADERS}
          columns={COLUMNS}
          filters={{ Stage: stage, Cycle: cycle, Push: push }}
          initialSearch={initialSearch}
          searchPlaceholder="EPC, QR, box or location code"
          emptyText="No tags"
          onData={(json) => setCount(json.recordsFiltered)}
          onError={setError}
          onAction={(act, row) => { if (act === "view") setOpen(row.epc); }}
        />
      </Card>
      <JourneyModal id={open} onClose={() => setOpen("")} />
    </PageShell>
  );
}

export default RfidStock;
