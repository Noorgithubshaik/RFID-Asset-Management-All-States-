import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Helmet from "react-helmet";
import $ from "jquery";
import { format } from "date-fns";

import "../../assets/css/admin-page-theme.css";
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";

import SideMenu from "./../../includes/oemadmin/sidemenu";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import { can } from "../../common/permissions.js";
import GetUanNos from "./getUanNos.js";
import { hasApscsclLink, currentState } from "./../../common/stateConfig.js";

// =====================================================================
// Pending UANs - rows of millpendinguanno, godownpendinguanno and
// fpspendinguanno, one tab per table.
// Data comes from POST /pendingUanReportRoutes/getPaginatedPendingUans
// (backend code: backend/PendingUAN_API.txt). Read only.
// Open a tab directly with /oempendinguans?type=GODOWN (MILL | GODOWN | FPS).
// =====================================================================

// `table` = the database table the backend reads for this tab
export const UAN_TYPES = [
  { key: "MILL", label: "Rice Mill", icon: "bx bx-buildings", table: "millpendinguanno" },
  { key: "GODOWN", label: "Buffer Godown", icon: "bx bx-package", table: "godownpendinguanno" },
  { key: "FPS", label: "Fair Price Shop", icon: "bx bx-store", table: "fpspendinguanno" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "0", label: "Pending" },
  { value: "1", label: "Completed" },
];

const pageStyles = `
  .puan-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .puan-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px; }
  .puan-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .puan-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .puan-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .puan-actions { display: flex; align-items: flex-end; gap: 10px; height: 100%; flex-wrap: wrap; }
  .puan-error { display: flex; align-items: center; gap: 8px; color: #b42318; background: #fef3f2; border: 1px solid #fecdca;
    border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 16px; }
  .puan-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
  .puan-tab { display: inline-flex; align-items: center; gap: 7px; padding: 8px 16px; border-radius: 999px;
    border: 1px solid #d0d5dd; background: #fff; color: #344054; font-size: 13px; font-weight: 600; cursor: pointer; }
  .puan-tab i { font-size: 17px; }
  .puan-tab.active { background: #1d3a8f; border-color: #1d3a8f; color: #fff; }
  .puan-table-wrap { width: 100%; overflow-x: auto; }
  .puan-table thead th { background: #f8f9fa; color: #374151; font-weight: 600; font-size: 13px; white-space: nowrap; }
  .puan-table tbody td { font-size: 13px; vertical-align: middle; white-space: nowrap; }
  .puan-muted { color: #9ca3af; }
  .puan-party small { display: block; color: #6b7280; font-size: 11.5px; }
  .puan-badge { display: inline-block; padding: 2px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; }
  .puan-badge.pending { background: #fff4ed; color: #b93815; }
  .puan-badge.done { background: #ecfdf3; color: #067647; }
  .puan-badge.unknown { background: #f2f4f7; color: #475467; }
`;

// values from the database are put into HTML, so escape them first
const esc = (v) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const dash = '<span class="puan-muted">—</span>';
const text = (v) => (v === null || v === undefined || v === "" ? dash : esc(v));

const renderStatus = (v) => {
  if (String(v) === "0") return '<span class="puan-badge pending">Pending</span>';
  if (String(v) === "1") return '<span class="puan-badge done">Completed</span>';
  return '<span class="puan-badge unknown">Unknown</span>';
};

// code on the first line, name below it
const renderParty = (code, name) =>
  code
    ? `<div class="puan-party"><strong>${esc(code)}</strong>${name ? `<small>${esc(name)}</small>` : ""}</div>`
    : dash;

const typeFromUrl = (search) => {
  const t = String(new URLSearchParams(search).get("type") || "").toUpperCase();
  return UAN_TYPES.some((x) => x.key === t) ? t : "MILL";
};

function PendingUans() {
  const API_HOST = localStorage.getItem("API_HOST");
  const API_PORT = localStorage.getItem("API_PORT");
  const DATE_FORMAT =
    (localStorage.getItem("DATE_FORMAT") || "dd-MM-yyyy").split(" ")[0] || "dd-MM-yyyy";

  const location = useLocation();
  const navigate = useNavigate();

  // the tab lives in the address (?type=...), so a refresh, the back button
  // and the dashboard links all open the same tab
  const type = typeFromUrl(location.search);
  const selectTab = (key) => {
    if (key !== type) navigate(`/oempendinguans?type=${key}`, { replace: true });
  };

  const holderRef = useRef(null);
  const dataTableRef = useRef(null);

  const [status, setStatus] = useState("");
  const [season, setSeason] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [filterError, setFilterError] = useState("");
  const appliedFiltersRef = useRef({});
  const [loadError, setLoadError] = useState("");

  const formatDateTime = (data) => {
    if (!data) return dash;
    const d = new Date(data);
    return isNaN(d) ? dash : format(d, DATE_FORMAT + " hh:mm:ss a");
  };

  // columns differ per table, so the table is rebuilt when the tab changes
  const columnsFor = (t) => {
    const common = [
      { title: "Sl No", data: "slno", render: (d) => text(d) },
      { title: "UAN No", data: "uan_number", render: (d) => (d ? `<strong>${esc(d)}</strong>` : dash) },
    ];
    const tail = [
      { title: "Season", data: "season", render: (d) => text(d) },
      { title: "Status", data: "status", render: (d) => renderStatus(d) },
    ];

    if (t === "MILL") {
      return [
        ...common,
        { title: "Rice Mill", data: "miller_id", render: (d, x, row) => renderParty(d, row.millerName) },
        { title: "Created Date", data: "created_date", render: (d) => formatDateTime(d) },
        { title: "Last Sync", data: "serviceDateTime", render: (d) => formatDateTime(d) },
        // not bags: API 2 sends no bag count; the backend fills this column itself
        { title: "Total", data: "total", render: (d) => text(d) },
        ...tail,
      ];
    }

    // TEMPORARY mapping for fpspendinguanno (agreed for now):
    //   db column godownId  -> shown as "Fair Price Shop ID"
    //   db column miller_id -> shown as "Godown ID" (the godown it comes from)
    // Codes only: the backend looks up godownId in the godown table and
    // miller_id in the rice mill table, which would give wrong names here.
    const placeColumns =
      t === "FPS"
        ? [
            { title: "Fair Price Shop ID", data: "godownId", render: (d) => renderParty(d, "") },
            { title: "Godown ID", data: "miller_id", render: (d) => renderParty(d, "") },
          ]
        : [
            { title: "Godown", data: "godownId", render: (d, x, row) => renderParty(d, row.godownName) },
            { title: "Rice Mill", data: "miller_id", render: (d, x, row) => renderParty(d, row.millerName) },
          ];

    return [
      ...common,
      ...placeColumns,
      { title: "Vehicle No", data: "vehicle_no", render: (d) => text(d) },
      { title: "CMR Transaction ID", data: "cmr_transid", render: (d) => text(d) },
      { title: "Truck Date", data: "truck_gen_date", render: (d) => formatDateTime(d) },
      { title: "Last Sync", data: "serviceDateTime", render: (d) => formatDateTime(d) },
      { title: "Bags", data: "no_bags", render: (d) => text(d) },
      ...tail,
    ];
  };

  useEffect(() => {
    $.fn.dataTable.ext.errMode = "none"; // errors are shown in the page instead of an alert
    setLoadError("");

    // a fresh <table> for every tab: DataTables can't change its columns in place
    const tableEl = document.createElement("table");
    tableEl.className = "table table-bordered puan-table w-100";
    holderRef.current.appendChild(tableEl);

    const $table = $(tableEl).DataTable({
      processing: true,
      serverSide: true,
      paging: true,
      searching: true,
      searchDelay: 500,
      order: [[0, "desc"]],
      language: {
        search: "Search:",
        searchPlaceholder: "UAN, mill, vehicle, CMR...",
        emptyTable: "No UAN records found",
        zeroRecords: "No matching records found",
        processing: "Loading...",
      },
      ajax: {
        url: `http://${API_HOST}:${API_PORT}/pendingUanReportRoutes/getPaginatedPendingUans`,
        type: "POST",
        contentType: "application/json",
        data: function (d) {
          const f = appliedFiltersRef.current;
          d.Type = type;
          if (f.Status) d.Status = f.Status;
          if (f.Season) d.Season = f.Season;
          if (f.FromDate && f.ToDate) {
            d.FromDate = f.FromDate;
            d.ToDate = f.ToDate;
          }
          return JSON.stringify(d);
        },
        dataSrc: (json) => (json && Array.isArray(json.data) ? json.data : []),
      },
      columns: columnsFor(type),
    });

    // xhr.dt fires after every request; json is null when the request failed
    $table.on("xhr.dt", (e, settings, json, xhr) => {
      if (json && Array.isArray(json.data)) {
        setLoadError("");
        return;
      }
      if (xhr && xhr.status === 404) {
        setLoadError(
          "The Pending UAN API was not found on the server. Add the code from backend/PendingUAN_API.txt and restart the backend.",
        );
      } else if (xhr && xhr.status === 0) {
        setLoadError("Could not reach the server. Check that the backend is running.");
      } else {
        const msg = xhr && xhr.responseJSON && (xhr.responseJSON.message || xhr.responseJSON.error);
        setLoadError(`Could not load Pending UANs${msg ? `: ${msg}` : ""}.`);
      }
    });

    dataTableRef.current = $table;
    return () => {
      $table.off("xhr.dt");
      $table.destroy(true); // true = also remove the <table> element
      dataTableRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const applyFilters = (e) => {
    e.preventDefault();
    if ((fromDate && !toDate) || (!fromDate && toDate)) {
      setFilterError("Select both From date and To date, or leave both empty.");
      return;
    }
    if (fromDate && toDate && fromDate > toDate) {
      setFilterError("From date must be on or before To date.");
      return;
    }
    setFilterError("");
    appliedFiltersRef.current = {
      Status: status,
      Season: season.trim(),
      FromDate: fromDate,
      ToDate: toDate,
    };
    if (dataTableRef.current) dataTableRef.current.ajax.reload();
  };

  const resetFilters = () => {
    setStatus("");
    setSeason("");
    setFromDate("");
    setToDate("");
    setFilterError("");
    appliedFiltersRef.current = {};
    if (dataTableRef.current) {
      dataTableRef.current.search("").order([0, "desc"]).ajax.reload();
    }
  };

  const current = UAN_TYPES.find((x) => x.key === type) || UAN_TYPES[0];
  const dateLabel = type === "MILL" ? "created date" : "truck date";

  return (
    <div>
      <Helmet>
        <title>Pending UANs | RFID Asset Management</title>
      </Helmet>
      <style>{pageStyles}</style>
      <div id="layout-wrapper">
        <header id="page-topbar">
          <TopMenu></TopMenu>
        </header>
        <SideMenu></SideMenu>

        <div className="main-content">
          <div className="page-content">
            <div className="container-fluid">
              {/* ---------- Page title ---------- */}
              <div className="row">
                <div className="col-12">
                  <div className="page-title-box d-sm-flex align-items-center justify-content-between">
                    <h4 className="mb-0 font-size-18">Pending UANs</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">Tags &amp; Assignments</li>
                        <li className="breadcrumb-item active">Pending UANs</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Tabs + filters ---------- */}
              <div className="card puan-card">
                <div className="card-header">
                  <h5 className="puan-title">UAN numbers received from {currentState().deptShort}</h5>
                  <p className="puan-subtitle">
                    Pending = tags not yet pushed against the UAN. Filters are optional.
                  </p>
                </div>
                <div className="card-body">
                  <div className="puan-tabs" role="tablist">
                    {UAN_TYPES.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        role="tab"
                        aria-selected={type === t.key}
                        className={`puan-tab${type === t.key ? " active" : ""}`}
                        onClick={() => selectTab(t.key)}
                      >
                        <i className={t.icon}></i> {t.label}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={applyFilters}>
                    <div className="row g-3">
                      <div className="col-lg-2 col-md-4 col-sm-6">
                        <label className="puan-label" htmlFor="puan-status">Status</label>
                        <select
                          id="puan-status"
                          className="form-select"
                          value={status}
                          onChange={(e) => setStatus(e.target.value)}
                        >
                          {STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-lg-2 col-md-4 col-sm-6">
                        <label className="puan-label" htmlFor="puan-season">Season</label>
                        <input
                          id="puan-season"
                          type="text"
                          className="form-control"
                          placeholder="e.g. KMS-26"
                          value={season}
                          onChange={(e) => setSeason(e.target.value)}
                        />
                      </div>
                      <div className="col-lg-2 col-md-4 col-sm-6">
                        <label className="puan-label" htmlFor="puan-from">From ({dateLabel})</label>
                        <input
                          id="puan-from"
                          type="date"
                          className="form-control"
                          value={fromDate}
                          onChange={(e) => setFromDate(e.target.value)}
                        />
                      </div>
                      <div className="col-lg-2 col-md-4 col-sm-6">
                        <label className="puan-label" htmlFor="puan-to">To ({dateLabel})</label>
                        <input
                          id="puan-to"
                          type="date"
                          className="form-control"
                          value={toDate}
                          onChange={(e) => setToDate(e.target.value)}
                        />
                      </div>
                      <div className="col-lg-4 col-md-8">
                        <div className="puan-actions">
                          <button type="submit" className="btn btn-primary">
                            <i className="fa fa-filter me-1"></i> Apply
                          </button>
                          <button type="button" className="btn btn-light" onClick={resetFilters}>
                            Reset
                          </button>
                        </div>
                      </div>
                    </div>
                    {filterError && (
                      <div className="puan-error mt-3 mb-0" role="alert">
                        <i className="fas fa-exclamation-circle"></i>
                        {filterError}
                      </div>
                    )}
                  </form>
                </div>
              </div>

              {/* ---------- Get UAN Nos (calls getPendingUans on the server) ---------- */}
              {/* APSCSCL connection: Andhra Pradesh only */}
              {can("PendingUAN", "add") && hasApscsclLink() && (
                <GetUanNos
                  type={type}
                  defaultSeason={season.trim()}
                  onDone={() => dataTableRef.current && dataTableRef.current.ajax.reload(null, false)}
                />
              )}

              {/* ---------- Table ---------- */}
              <div className="card puan-card">
                <div className="card-header">
                  <h5 className="puan-title"><i className={`${current.icon} me-1`}></i>{current.label} UANs</h5>
                  <p className="puan-subtitle">Source table: {current.table}</p>
                </div>
                <div className="card-body">
                  {loadError && (
                    <div className="puan-error" role="alert">
                      <i className="fas fa-exclamation-circle"></i>
                      {loadError}
                    </div>
                  )}
                  {/* DataTables owns everything inside this div; React never renders into it */}
                  <div ref={holderRef} className="puan-table-wrap"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default PendingUans;
