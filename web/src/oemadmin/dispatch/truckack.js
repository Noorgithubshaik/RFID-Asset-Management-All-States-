import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { PageShell, Card, Stat, apiUrl, apiError, fmtNum, fmtClock } from "../../common/TagJourney.js";
import ServerTable, { esc, mono, numCell, badge, btn } from "../../common/ServerTable.js";
import { can } from "../../common/permissions.js";
import { STATUS_TONE } from "./dispatches.js";

// =====================================================================
// Truck Sheet Acknowledgement: the trucks that are on the way to (or have reached) a destination,
// with the date range, search and status filters. "Acknowledge" opens the dispatch with the
// acknowledgement form (verification statement, moisture / FAQ readings) ready.
// API: /dispatchRoutes/list (AckDue, Ack, FromDate, ToDate, Season), /dispatchRoutes/options, /dispatchRoutes/summary
// =====================================================================

const mtOf = (r) => (r.NetWeightMT !== null && r.NetWeightMT !== undefined ? Number(r.NetWeightMT) : r.QuantityQuintals !== null && r.QuantityQuintals !== undefined ? Number(r.QuantityQuintals) / 10 : null);

const COLUMNS = [
  { data: "DispatchNo", render: (v, t, r) => `<b>${mono(v)}</b><div class="tj-muted">UAN ${esc(r.UanNo)}</div>` },
  { data: "WayBillNo", render: (v, t, r) => (v ? `${esc(v)}<div class="tj-muted">${esc(r.WayBillDate || "")}</div>` : '<span class="tj-muted">–</span>') },
  { data: "DispatchedOn", render: (v, t, r) => esc(fmtClock(v || r.CreatedOn)) },
  { data: "FromCode", render: (v, t, r) => `${esc(r.fromName || "")} <span class="tj-muted">(${esc(v)})</span>` },
  { data: "ToCode", render: (v, t, r) => `${esc(r.toName || "")} <span class="tj-muted">(${esc(v)})</span>` },
  { data: "VehicleNo", render: (v, t, r) => `<b>${esc(v || "–")}</b><div class="tj-muted">${esc(r.DriverName || "")} ${esc(r.DriverMobile || "")}</div><div class="tj-muted">${esc(r.DriverLicenseNo || "")}</div>` },
  { data: "ExpectedBags", render: numCell },
  { data: "NetWeightMT", render: (v, t, r) => (mtOf(r) === null ? "–" : esc(fmtNum(Number(mtOf(r).toFixed(3))))) },
  { data: "AckMoisture", render: (v) => (v === null || v === undefined ? '<span class="tj-muted">–</span>' : `${esc(String(Number(v)))} %`) },
  { data: "Status", render: (v) => badge(v, STATUS_TONE[v] || "gray") },
  {
    data: "AckStatus",
    render: (v, t, r) => (v === "Acknowledged" ? badge(r.AckFaqOk === "0" ? "Acknowledged · FAQ flag" : "Acknowledged", r.AckFaqOk === "0" ? "red" : "green") : badge("Pending", "orange")),
  },
  { data: null, render: (v, t, r) => `${r.AckStatus === "Pending" && ACK_ALLOWED() ? btn("ack", "Acknowledge", "fa-clipboard-check") : ""} ${btn("open", "Open", "fa-folder-open")}` },
];
const ACK_ALLOWED = () => can("Dispatch", "edit");
const HEADERS = ["Document / UAN", "Way bill", "Date of transport", "From", "To", "Vehicle / driver", "Bags", "Net (MT)", "Moisture", "Status", "Acknowledgement", "Action"];

const iso = (d) => d.toISOString().slice(0, 10);

function TruckAck() {
  const navigate = useNavigate();
  const today = new Date();
  const [options, setOptions] = useState(null);
  const [summary, setSummary] = useState(null);
  const [from, setFrom] = useState(iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30)));
  const [to, setTo] = useState(iso(today));
  const [ack, setAck] = useState("due"); // due | Acknowledged | all
  const [season, setSeason] = useState("");
  const [error, setError] = useState("");
  const [count, setCount] = useState(null);

  useEffect(() => {
    axios.get(apiUrl("dispatchRoutes/options")).then((r) => setOptions(r.data)).catch((e) => setError(apiError(e, "Unable to load the options.")));
  }, []);
  useEffect(() => {
    axios.get(apiUrl("dispatchRoutes/summary"), { params: { season } }).then((r) => setSummary(r.data)).catch(() => {});
  }, [season, count]);

  // only trucks that have left (not Created / Cancelled ones)
  const filters = {
    FromDate: from, ToDate: to, Season: season, Status: "sent",
    AckDue: ack === "due",
    Ack: ack === "Acknowledged" ? "Acknowledged" : "",
  };

  return (
    <PageShell title="Truck Sheet Acknowledgement" crumb="Dispatch" subtitle="Trucks on the way to a destination: verify the load and record the moisture / FAQ readings.">
      {options && !options.ready && (
        <div className="tj-alert err">The dispatch tables are missing or old. In the backend folder run <code>node scripts/add-dispatch-tables.mjs</code> and then <code>node scripts/add-dispatch-details.mjs</code>.</div>
      )}
      {error && <div className="tj-alert err" role="alert">{error}</div>}

      <div className="tj-stats">
        <Stat icon="fa-clipboard-list" color="#b54708" soft="#fff4ed" value={summary ? summary.ackDue : null} label="Awaiting acknowledgement"
          onClick={() => setAck("due")} on={ack === "due"} />
        <Stat icon="fa-shipping-fast" color="#475467" soft="#f2f4f7" value={summary ? summary.status["In Transit"]?.count || 0 : null} label="In transit" />
        <Stat icon="fa-check-double" color="#067647" soft="#ecfdf3" value={summary ? (summary.status.Received?.count || 0) + (summary.status["Received Short"]?.count || 0) : null} label="Received" />
      </div>

      <Card
        title="Trucks"
        subtitle={count === null ? "Loading…" : `${fmtNum(count)} trucks`}
        actions={
          <div className="d-flex gap-2 flex-wrap align-items-center">
            <label className="tj-muted mb-0" htmlFor="ta-from">From</label>
            <input id="ta-from" type="date" className="form-control form-control-sm" style={{ width: "auto" }} value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            <label className="tj-muted mb-0" htmlFor="ta-to">To</label>
            <input id="ta-to" type="date" className="form-control form-control-sm" style={{ width: "auto" }} value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            <select className="form-select form-select-sm" style={{ width: "auto" }} value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season">
              <option value="">All seasons</option>
              {(options?.seasons || []).map((s) => <option key={s.SeasonCode} value={s.SeasonCode}>{s.SeasonCode}</option>)}
            </select>
            <select className="form-select form-select-sm" style={{ width: "auto" }} value={ack} onChange={(e) => setAck(e.target.value)} aria-label="Acknowledgement">
              <option value="due">Awaiting acknowledgement</option>
              <option value="Acknowledged">Acknowledged</option>
              <option value="all">All trucks</option>
            </select>
          </div>
        }
      >
        {options?.ready && (
          <ServerTable
            url={apiUrl("dispatchRoutes/list")}
            headers={HEADERS}
            columns={COLUMNS}
            filters={filters}
            sortable={["DispatchNo", "DispatchedOn", "ExpectedBags"]}
            defaultSort={["DispatchedOn", "desc"]}
            searchPlaceholder="Document, way bill, vehicle, driver"
            emptyText={ack === "due" ? "No truck is waiting for acknowledgement" : "No trucks in this range"}
            onData={(json) => setCount(json.recordsFiltered)}
            onError={setError}
            onAction={(act, row) => {
              if (act === "ack") navigate(`/oemdispatch?id=${row.DispatchID}&ack=1`);
              if (act === "open") navigate(`/oemdispatch?id=${row.DispatchID}`);
            }}
          />
        )}
      </Card>
    </PageShell>
  );
}

export default TruckAck;
