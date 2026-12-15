import React, { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import $ from "jquery";
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";
import {
  PageShell, Card, Stat, JourneyModal, apiBase, apiError, fmtClock, fmtNum,
} from "../../common/TagJourney.js";

// =====================================================================
// Completed Cycles (ported from "rfid-tracking-system new"): one row per tag and
// closed cycle (cycleclosetagshistory). Closed cycles are read-only; closing is done on
// Reports > Tag Cycle Details > Close cycle.
// API: GET /tagTrackingRoutes/completedSummary, POST /tagTrackingRoutes/completedCycles
// =====================================================================

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dash = '<span class="tj-muted">–</span>';

function CompletedCycles() {
  const tableRef = useRef(null);
  const dtRef = useRef(null);
  const filtersRef = useRef({});
  const [cycle, setCycle] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [filterError, setFilterError] = useState("");
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");

  const loadSummary = useCallback(() => {
    axios.get(`${apiBase()}/completedSummary`)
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
        searchPlaceholder: "EPC, QR, box or close ID",
        emptyTable: "No closed cycles yet",
        zeroRecords: "No matching cycles",
        processing: "Loading...",
      },
      ajax: {
        url: `${apiBase()}/completedCycles`,
        type: "POST",
        contentType: "application/json",
        data: (d) => JSON.stringify({ ...d, ...filtersRef.current }),
        dataSrc: (json) => (json && Array.isArray(json.data) ? json.data : []),
      },
      columns: [
        { data: "epc", render: (v) => `<span class="tj-mono">${esc(v)}</span>` },
        { data: "qr", render: (v) => (v ? `<span class="tj-mono">${esc(v)}</span>` : dash) },
        { data: "cycle", render: (v) => `Cycle ${esc(v)}` },
        { data: "box", render: (v) => (v ? `<span class="tj-mono">${esc(v)}</span>` : dash) },
        { data: "startDate", render: (v) => (v ? esc(fmtClock(v, false)) : dash) },
        { data: "closeDate", render: (v) => esc(fmtClock(v)) },
        { data: "visited", render: (v) => esc(fmtNum(v)) },
        { data: "durationDays", render: (v) => (v === null || v === undefined ? dash : `${esc(v)} days`) },
        { data: "closeId", render: (v) => (v ? `<span class="tj-mono">${esc(v)}</span>` : dash) },
        { data: null, render: () => '<button type="button" class="tj-row-btn" data-act="view"><i class="fa fa-eye"></i> View</button>' },
      ],
    });
    table.on("xhr.dt", (e, s, json, xhr) => {
      if (json && Array.isArray(json.data)) setError("");
      else setError(xhr && xhr.status === 0 ? "Could not reach the server. Check that the backend is running." : `Could not load completed cycles${xhr?.responseJSON?.error ? `: ${xhr.responseJSON.error}` : "."}`);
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
    if (fromDate && toDate && fromDate > toDate) {
      setFilterError("Closed from must be on or before Closed to.");
      return;
    }
    setFilterError("");
    filtersRef.current = { Cycle: cycle, FromDate: fromDate, ToDate: toDate };
    dtRef.current?.ajax.reload();
  };
  const reset = () => {
    setCycle(""); setFromDate(""); setToDate(""); setFilterError("");
    filtersRef.current = {};
    dtRef.current?.search("").ajax.reload();
    loadSummary();
  };

  const s = summary || {};
  return (
    <PageShell
      title="Completed Cycles"
      crumb="RFID Lifecycle"
      subtitle="Every closed cycle of every tag. Closed cycles are kept as they were when the tag is used again."
    >
      <div className="tj-stats">
        <Stat icon="fa-check-double" color="#067647" soft="#ecfdf3" value={summary ? s.completed : null} label="Completed cycles"
          hint={summary ? `${fmtNum(s.tags)} tags` : ""} />
        <Stat icon="fa-hourglass-half" color="#175cd3" soft="#eff8ff" value={summary ? s.avgDurationDays : null} label="Average cycle duration (days)"
          hint={summary && s.avgBasedOn ? `Latest ${fmtNum(s.avgBasedOn)} closures with a start date` : "Needs load records in the history"} />
        <Stat icon="fa-redo" color="#5925dc" soft="#f4f3ff" value={summary ? s.reusedTags : null} label="Tags closed more than once" hint="Already re-used" />
        <Stat icon="fa-clipboard-check" color="#b54708" soft="#fff4ed" value={summary ? s.closings : null} label="Cycle closings" hint="Close actions (Tag Cycle Details)" />
      </div>

      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <Card title="Filters">
        <form onSubmit={apply}>
          <div className="row g-3 align-items-end">
            <div className="col-md-2">
              <label className="tj-label" htmlFor="cc-cycle">Cycle number</label>
              <input id="cc-cycle" type="number" min="1" step="1" className="form-control" placeholder="All" value={cycle}
                onChange={(e) => setCycle(e.target.value)} />
            </div>
            <div className="col-md-3">
              <label className="tj-label" htmlFor="cc-from">Closed from</label>
              <input id="cc-from" type="date" className="form-control" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="col-md-3">
              <label className="tj-label" htmlFor="cc-to">Closed to</label>
              <input id="cc-to" type="date" className="form-control" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
            <div className="col-md-4 d-flex gap-2">
              <button type="submit" className="btn btn-primary"><i className="fa fa-filter me-1"></i>Apply</button>
              <button type="button" className="btn btn-light" onClick={reset}>Reset</button>
            </div>
          </div>
          {filterError && <div className="tj-alert err mt-3 mb-0">{filterError}</div>}
        </form>
      </Card>

      <Card title="Completed cycles" subtitle="Newest closure first. Click View to see the tag's cycles and movements.">
        <div>
          <table ref={tableRef} className="table table-bordered tj-table w-100">
            <thead>
              <tr>
                <th>EPC</th><th>QR code</th><th>Cycle</th><th>Last tag box</th><th>Start date</th><th>Closure date</th>
                <th>Locations visited</th><th>Duration</th><th>Close ID</th><th>Action</th>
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

export default CompletedCycles;
