import React, { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import $ from "jquery";
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";
import {
  PageShell, Card, Stat, JourneyModal, apiBase, apiError, fmtClock, statusTone,
} from "../../common/TagJourney.js";

// =====================================================================
// Active Cycles (ported from "rfid-tracking-system new"): tags that are in the
// chain now (department ... fair price shop) and whose cycle is not closed yet.
// API: GET /tagTrackingRoutes/activeSummary, POST /tagTrackingRoutes/activeCycles
// =====================================================================

const STAGE_OPTIONS = [
  { value: "", label: "All stages" },
  { value: "dept", label: "Department" },
  { value: "ricemill", label: "Rice Mill" },
  { value: "godown", label: "Buffer Godown" },
  { value: "mls", label: "MLS Point" },
  { value: "fps", label: "Fair Price Shop (awaiting closure)" },
];

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dash = '<span class="tj-muted">–</span>';

function ActiveCycles() {
  const tableRef = useRef(null);
  const dtRef = useRef(null);
  const filtersRef = useRef({});
  const [stage, setStage] = useState("");
  const [cycle, setCycle] = useState("");
  const [transit, setTransit] = useState("");
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");

  const loadSummary = useCallback(() => {
    axios.get(`${apiBase()}/activeSummary`)
      .then((r) => setSummary(r.data))
      .catch((e) => setError(apiError(e, "Unable to load the summary.")));
  }, []);

  useEffect(() => {
    loadSummary();
    $.fn.dataTable.ext.errMode = "none";
    const table = $(tableRef.current).DataTable({
      processing: true,
      serverSide: true,
      searching: true,
      searchDelay: 500,
      ordering: false,
      language: {
        search: "Search:",
        searchPlaceholder: "EPC, QR, box or location code",
        emptyTable: "No active cycles",
        zeroRecords: "No matching tags",
        processing: "Loading...",
      },
      ajax: {
        url: `${apiBase()}/activeCycles`,
        type: "POST",
        contentType: "application/json",
        data: (d) => JSON.stringify({ ...d, ...filtersRef.current }),
        dataSrc: (json) => (json && Array.isArray(json.data) ? json.data : []),
      },
      columns: [
        { data: "epc", render: (v) => `<span class="tj-mono">${esc(v)}</span>` },
        { data: "qr", render: (v) => (v ? `<span class="tj-mono">${esc(v)}</span>` : dash) },
        { data: "box", render: (v) => (v ? `<span class="tj-mono">${esc(v)}</span>` : dash) },
        { data: "cycle", render: (v) => `Cycle ${esc(v)}` },
        {
          data: "locationName",
          render: (v, t, r) => `<b>${esc(r.stageLabel)}</b><div class="tj-muted">${esc(v || r.locationCode || "")}${v && r.locationCode ? ` (${esc(r.locationCode)})` : ""}</div>`,
        },
        { data: "lastMove", render: (v) => esc(fmtClock(v)) },
        { data: "cycleStart", render: (v) => esc(fmtClock(v, false)) },
        { data: "status", render: (v) => `<span class="tj-badge ${statusTone(v)}">${esc(v)}</span>` },
        { data: null, orderable: false, render: () => '<button type="button" class="tj-row-btn" data-act="view"><i class="fa fa-eye"></i> View</button>' },
      ],
    });
    table.on("xhr.dt", (e, s, json, xhr) => {
      if (json && Array.isArray(json.data)) setError("");
      else setError(xhr && xhr.status === 0 ? "Could not reach the server. Check that the backend is running." : `Could not load active cycles${xhr?.responseJSON?.error ? `: ${xhr.responseJSON.error}` : "."}`);
    });
    $(tableRef.current).on("click", "button[data-act=view]", function () {
      const row = table.row($(this).closest("tr")).data();
      if (row) setOpen(row.epc);
    });
    dtRef.current = table;
    const el = tableRef.current;
    return () => {
      $(el).off("click", "button[data-act=view]");
      table.off("xhr.dt");
      table.destroy();
    };
  }, [loadSummary]);

  const apply = (e) => {
    e.preventDefault();
    filtersRef.current = { Stage: stage, Cycle: cycle, InTransit: transit };
    dtRef.current?.ajax.reload();
  };
  const reset = () => {
    setStage(""); setCycle(""); setTransit("");
    filtersRef.current = {};
    dtRef.current?.search("").ajax.reload();
    loadSummary();
  };

  const s = summary || {};
  return (
    <PageShell
      title="Active Cycles"
      crumb="RFID Lifecycle"
      subtitle="Tags in the chain now (department to fair price shop) whose cycle has not been closed yet."
    >
      <div className="tj-stats">
        <Stat icon="fa-sync-alt" color="#b54708" soft="#fff4ed" value={summary ? s.active : null} label="Active cycles" hint="Tags assigned somewhere in the chain" />
        <Stat icon="fa-shipping-fast" color="#175cd3" soft="#eff8ff" value={summary ? s.inTransit : null} label="In transit" hint="Loaded, not yet unloaded" />
        <Stat icon="fa-redo" color="#5925dc" soft="#f4f3ff" value={summary ? s.reused : null} label="On a second (or later) cycle" hint="Re-used after an earlier closure" />
        <Stat icon="fa-exclamation-triangle" color="#b42318" soft="#fef3f2" value={summary ? s.inactive : null} label="Exceptions" hint="Inactive / damaged tags" />
      </div>
      {summary?.byStage && (
        <div className="tj-stats">
          {summary.byStage.map((b) => (
            <Stat key={b.stage} icon="fa-map-marker-alt" color="#1a4f9c" soft="#eef4ff" value={b.tags} label={b.label} hint="Tags at this stage now" />
          ))}
        </div>
      )}

      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <Card title="Filters">
        <form onSubmit={apply}>
          <div className="row g-3 align-items-end">
            <div className="col-md-3">
              <label className="tj-label" htmlFor="ac-stage">Current stage</label>
              <select id="ac-stage" className="form-select" value={stage} onChange={(e) => setStage(e.target.value)}>
                {STAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="col-md-2">
              <label className="tj-label" htmlFor="ac-cycle">Cycle number</label>
              <select id="ac-cycle" className="form-select" value={cycle} onChange={(e) => setCycle(e.target.value)}>
                <option value="">All cycles</option>
                <option value="1">Cycle 1</option>
                <option value="2">Cycle 2</option>
                <option value="3+">Cycle 3 or later</option>
              </select>
            </div>
            <div className="col-md-3">
              <label className="tj-label" htmlFor="ac-transit">Movement</label>
              <select id="ac-transit" className="form-select" value={transit} onChange={(e) => setTransit(e.target.value)}>
                <option value="">All</option>
                <option value="1">In transit only</option>
                <option value="0">At a location only</option>
              </select>
            </div>
            <div className="col-md-4 d-flex gap-2">
              <button type="submit" className="btn btn-primary"><i className="fa fa-filter me-1"></i>Apply</button>
              <button type="button" className="btn btn-light" onClick={reset}>Reset</button>
            </div>
          </div>
        </form>
      </Card>

      <Card title="Active cycles" subtitle="Newest movement first. Click View to see the tag's cycle timeline.">
        <div>
          <table ref={tableRef} className="table table-bordered tj-table w-100">
            <thead>
              <tr>
                <th>EPC</th><th>QR code</th><th>Tag box</th><th>Cycle</th><th>Current location</th>
                <th>Last movement</th><th>Cycle start</th><th>Status</th><th>Action</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
        </div>
      </Card>

      <JourneyModal id={open} onClose={() => setOpen("")} />
    </PageShell>
  );
}

export default ActiveCycles;
