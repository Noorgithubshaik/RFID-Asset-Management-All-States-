import React, { useState, useEffect, useRef } from "react";
import "../../assets/css/admin-page-theme.css";
import $ from "jquery";
import axios from "axios";
import Select from "react-select";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { format, isBefore, isEqual } from "date-fns";

import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";

// Reuse your existing layout, exactly like OEMTransactions.jsx does:
import SideMenu from "./../../includes/oemadmin/sidemenu";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import { can } from "./../../common/permissions.js";
import { ClosedCycles, CloseCycle, cycleStyles, canSeeClosedCycles, canCloseCycle } from "./tagCycleClose.js";

// -----------------------------------------------------------------
// "For" options -> maps straight to PARTY_CONFIG keys on the backend
// -----------------------------------------------------------------
const FOR_OPTIONS = [
  { value: "DEPT", label: "Department", icon: "fa-building" },
  { value: "RM", label: "Rice Mill", icon: "fa-industry" },
  { value: "GD", label: "Buffer Godown/FCI", icon: "fa-warehouse" },
  { value: "ML", label: "MLS Point", icon: "fa-map-marker-alt" },
  { value: "FPS", label: "Fair Price Shop", icon: "fa-store" },
  { value: "TAGBOX", label: "TagBox", icon: "fa-tag" },
];

const TYPE_OPTIONS = [
  { value: "Select", label: "Select report type" },
  { value: "1", label: "Today" },
  { value: "2", label: "Single date" },
  { value: "3", label: "Date range" },
  { value: "4", label: "Monthly" },
  { value: "5", label: "Yearly" },
];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// Small, scoped styles so the page looks consistent with the admin theme
const pageStyles = `
  .tcr-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .tcr-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px; }
  .tcr-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .tcr-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .tcr-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .tcr-section { padding-bottom: 20px; margin-bottom: 20px; border-bottom: 1px solid #f1f3f5; }
  .tcr-pills { display: flex; flex-wrap: wrap; gap: 8px; }
  .tcr-pill { border: 1px solid #d1d5db; background: #fff; color: #374151; border-radius: 6px; padding: 8px 14px;
    font-size: 13px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: background .15s, border-color .15s; }
  .tcr-pill:hover { background: #f9fafb; }
  .tcr-pill:focus-visible { outline: 2px solid #556ee6; outline-offset: 2px; }
  .tcr-pill.active { background: #556ee6; border-color: #556ee6; color: #fff; }
  .tcr-actions { display: flex; align-items: center; gap: 10px; }
  .tcr-error { display: flex; align-items: center; gap: 8px; color: #b42318; background: #fef3f2; border: 1px solid #fecdca;
    border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-top: 16px; }
  .tcr-tabs { border-bottom: 1px solid #e9ecef; margin-bottom: 16px; }
  .tcr-tabs .nav-link { color: #6b7280; font-weight: 600; font-size: 14px; border: 0; border-bottom: 2px solid transparent; padding: 10px 18px; }
  .tcr-tabs .nav-link.active { color: #556ee6; border-bottom-color: #556ee6; background: transparent; }
  .tcr-empty { text-align: center; padding: 56px 16px; color: #6b7280; }
  .tcr-empty i { font-size: 36px; color: #c4c9d4; margin-bottom: 12px; display: block; }
  .tcr-empty h5 { font-size: 16px; color: #374151; margin-bottom: 4px; }
  .tcr-table thead th { background: #f8f9fa; color: #374151; font-weight: 600; font-size: 13px; white-space: nowrap; }
  .tcr-table tbody td { font-size: 13px; vertical-align: middle; }
  .tcr-muted { color: #9ca3af; }
  .tcr-cycle { display: inline-block; min-width: 28px; text-align: center; padding: 2px 8px; border-radius: 12px;
    background: #eef2ff; color: #3b4cca; font-weight: 600; font-size: 12px; }
  .tcr-card .react-datepicker-wrapper { width: 100%; }
`;

function TagCycleReports() {
  // tabs: Cycle report (Allow), Closed cycles (View), Close cycle (Add)
  const tabs = [
    { key: "report", label: "Cycle report", icon: "fa-chart-bar", show: can("Reports") },
    { key: "closed", label: "Closed cycles", icon: "fa-history", show: canSeeClosedCycles() },
    { key: "close", label: "Close cycle", icon: "fa-sync-alt", show: canCloseCycle() },
  ].filter((t) => t.show);
  const [pageTab, setPageTab] = useState((tabs[0] && tabs[0].key) || "report");
  // a tab is built the first time it is opened, then kept (its table keeps page / search)
  const [opened, setOpened] = useState({ report: true });
  const [closedReload, setClosedReload] = useState(0);
  const openTab = (key) => {
    setPageTab(key);
    setOpened((o) => ({ ...o, [key]: true }));
  };

  const API_HOST = localStorage.getItem("API_HOST");
  const API_PORT = localStorage.getItem("API_PORT");
  const DATE_FORMAT = localStorage.getItem("DATE_FORMAT") || "dd-MM-yyyy";

  const current = new Date();

  // ---- "For" + selected ID ----
  const [reportFor, setReportFor] = useState("DEPT");
  const [partyOptions, setPartyOptions] = useState([]);
  const [selectedCode, setSelectedCode] = useState("All");
  const inputCodeRef = useRef();

  // ---- Type (date filter mode) ----
  const [reportType, setReportType] = useState("Select");
  const inputRTRef = useRef();

  const [isDate, setIsDate] = useState(false);
  const [isDates, setIsDates] = useState(false);
  const [isMonthly, setIsMonthly] = useState(false);
  const [isYearly, setIsYearly] = useState(false);

  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [monthly, setMonthly] = useState("");
  const [yearly, setYearly] = useState("");

  // ---- Season (optional) ----
  // Rabi/Kharif skip the date/month/year filter entirely;
  // Mixed (or blank) still uses the date/month/year the user picks.
  const [season, setSeason] = useState("");

  const [errMessage, setErrMessage] = useState("");

  // ---- Active tab: Load | Unload ----
  const [activeMode, setActiveMode] = useState("Load");

  // Whether the user has run a report yet (controls the empty state)
  const [loaded, setLoaded] = useState(false);

  const loadingTableRef = useRef(null);
  const unloadingTableRef = useRef(null);
  const loadingDT = useRef(null);
  const unloadingDT = useRef(null);

  // Date inputs are used only when season is blank or Mixed
  const useDateFilter = season === "" || season === "Mixed";
  const typeChosen = reportType !== "Select" && reportType !== "";
  const forLabel = FOR_OPTIONS.find((o) => o.value === reportFor)?.label;

  // -----------------------------------------------------------------
  // Load the searchable ID dropdown whenever "For" changes
  // -----------------------------------------------------------------
  useEffect(() => {
    if (
      reportFor === "TAGBOX" ||
      FOR_OPTIONS.some((o) => o.value === reportFor)
    ) {
      getPartyOptions(reportFor);
    }
    setSelectedCode("All");
    // eslint-disable-next-line
  }, [reportFor]);

  const getPartyOptions = async (type) => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/tagCycleReportRoutes/getPartyOptions/${type}`,
      );
      setPartyOptions(response.data.data || []);
    } catch (e) {
      console.log(e);
      setPartyOptions([{ value: "All", label: "All" }]);
    }
  };

  // -----------------------------------------------------------------
  // Type select -> toggle which date inputs show
  // -----------------------------------------------------------------
  const getReportType = (e) => {
    const a = e.target.value;
    setReportType(a);
    setIsDate(a === "2");
    setIsDates(a === "3");
    setIsMonthly(a === "4");
    setIsYearly(a === "5");
  };

  const isValidRange = () =>
    isBefore(startDate, endDate) && !isEqual(startDate, endDate);

  // -----------------------------------------------------------------
  // Column definitions -- 8 columns each, matching the <thead> of the
  // Load / Unload tables. Only the date column differs.
  // -----------------------------------------------------------------
  const dash = '<span class="tcr-muted">—</span>';

  const buildColumns = (mode) => [
    { data: "SlNo" },
    {
      data: "TagBoxID",
      render: (data) => (data ? `<strong>${data}</strong>` : dash),
    },
    { data: "FromCode", render: (data) => data || dash },
    { data: "ToCode", render: (data) => data || dash },
    { data: "InternalID1", render: (data) => data || dash },
    mode === "Load"
      ? {
          data: "LoadDateTime",
          render: (data) =>
            data ? format(new Date(data), DATE_FORMAT + " HH:mm:ss") : dash,
        }
      : {
          data: "UnLoadDateTime",
          render: (data) =>
            data ? format(new Date(data), DATE_FORMAT + " HH:mm:ss") : dash,
        },
    {
      data: "CycleNo",
      render: (data) =>
        data !== null && data !== undefined
          ? `<span class="tcr-cycle">${data}</span>`
          : dash,
    },
    {
      data: "CycleCompletedDate",
      render: (data) => (data ? format(new Date(data), DATE_FORMAT) : dash),
    },
  ];

  // -----------------------------------------------------------------
  // Builds (or rebuilds) the server-side DataTable for a given mode
  // mode = "Load" | "Unload"
  // -----------------------------------------------------------------
  const buildTable = (mode) => {
    const tableEl =
      mode === "Load" ? loadingTableRef.current : unloadingTableRef.current;
    const dtRefHolder = mode === "Load" ? loadingDT : unloadingDT;

    if ($.fn.dataTable.isDataTable(tableEl)) {
      $(tableEl).DataTable().clear().destroy();
    }

    const $table = $(tableEl).DataTable({
      processing: true,
      serverSide: true,
      paging: true,
      searching: true,
      responsive: true,
      language: {
        search: "Search:",
        searchPlaceholder: "Tag box, code, ID...",
        emptyTable: "No records found for the selected filters",
        zeroRecords: "No matching records found",
        processing: "Loading...",
      },
      ajax: {
        url: `http://${API_HOST}:${API_PORT}/tagCycleReportRoutes/getPaginatedTagCycleHistory`,
        type: "POST",
        contentType: "application/json",
        data: function (d) {
          d.For = reportFor;
          d.Mode = mode; // "Load" | "Unload"
          if (reportFor === "TAGBOX") {
            d.TagBoxID = selectedCode;
          } else {
            d.Code = selectedCode;
          }

          // Date filter only when season is blank / Mixed
          if (useDateFilter) {
            if (reportType === "1") d.Type = "Only";
            else if (reportType === "2") {
              d.Type = "Date";
              d.FromDate = startDate;
            } else if (reportType === "3") {
              d.Type = "Dates";
              d.FromDate = startDate;
              d.ToDate = endDate;
            } else if (reportType === "4") {
              d.Type = "Monthly";
              d.Month = monthly;
            } else if (reportType === "5") {
              d.Type = "Yearly";
              d.Year = yearly;
            }
          }

          if (season) d.Season = season;

          return JSON.stringify(d);
        },
        dataSrc: (json) => json.data,
      },
      columns: buildColumns(mode),
    });

    dtRefHolder.current = $table;
  };

  // -----------------------------------------------------------------
  // Get Data
  // -----------------------------------------------------------------
  const getData = (e) => {
    e.preventDefault();

    if (reportFor !== "TAGBOX" && !selectedCode) {
      setErrMessage("Select the ID");
      inputCodeRef.current && inputCodeRef.current.focus();
      return;
    }
    if (!typeChosen) {
      setErrMessage("Select the report type");
      inputRTRef.current && inputRTRef.current.focus();
      return;
    }

    // Date validations apply only when the date inputs are visible
    if (useDateFilter) {
      if (isDates && !isValidRange()) {
        setErrMessage("From Date must be earlier than To Date and not equal.");
        return;
      }
      if (isMonthly && !monthly) {
        setErrMessage("Select the month");
        return;
      }
      if (isYearly && !yearly) {
        setErrMessage("Select the year");
        return;
      }
    }

    setErrMessage("");
    setLoaded(true);

    // Build both tabs so switching tabs afterwards doesn't need
    // another "Get Data" click.
    buildTable("Load");
    buildTable("Unload");
  };

  // -----------------------------------------------------------------
  // Reset filters and clear the tables
  // -----------------------------------------------------------------
  const resetFilters = () => {
    [loadingTableRef, unloadingTableRef].forEach((ref) => {
      if (ref.current && $.fn.dataTable.isDataTable(ref.current)) {
        $(ref.current).DataTable().clear().destroy();
      }
    });
    setReportFor("DEPT");
    setSelectedCode("All");
    setReportType("Select");
    setIsDate(false);
    setIsDates(false);
    setIsMonthly(false);
    setIsYearly(false);
    setStartDate(new Date());
    setEndDate(new Date());
    setMonthly("");
    setYearly("");
    setSeason("");
    setErrMessage("");
    setActiveMode("Load");
    setLoaded(false);
  };

  const datePickerProps = {
    className: "form-control",
    maxDate: current,
    dateFormat: "dd-MM-yyyy",
  };

  const dateCol = "col-md-4";

  return (
    <div>
      <style>{pageStyles + cycleStyles}</style>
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
                    <h4 className="mb-0 font-size-18">Tag Cycle Details</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">Reports</li>
                        <li className="breadcrumb-item active">Tag Cycle</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Page tabs ---------- */}
              {tabs.length > 1 && (
                <ul className="nav tcr-tabs tcr-page-tabs mb-3" role="tablist">
                  {tabs.map((t) => (
                    <li className="nav-item" key={t.key}>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={pageTab === t.key}
                        className={`nav-link${pageTab === t.key ? " active" : ""}`}
                        onClick={() => openTab(t.key)}
                      >
                        <i className={`fa ${t.icon} me-1`} /> {t.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {/* ---------- Closed cycles ---------- */}
              {opened.closed && canSeeClosedCycles() && (
                <div className="row" style={{ display: pageTab === "closed" ? "" : "none" }}>
                  <div className="col-12">
                    <div className="card tcr-card">
                      <div className="card-header">
                        <h5 className="tcr-title">Closed cycles</h5>
                        <p className="tcr-subtitle">Every cycle close from the mobile app and the web. Open one to see its tags.</p>
                      </div>
                      <div className="card-body">
                        <ClosedCycles reloadKey={closedReload} />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ---------- Close cycle ---------- */}
              {opened.close && canCloseCycle() && (
                <div className="row" style={{ display: pageTab === "close" ? "" : "none" }}>
                  <div className="col-12">
                    <div className="card tcr-card">
                      <div className="card-header">
                        <h5 className="tcr-title">Close cycle</h5>
                        <p className="tcr-subtitle">
                          Tags that reached the Fair Price Shop go back to the MLS Point and start the next cycle.
                        </p>
                      </div>
                      <div className="card-body">
                        <CloseCycle onClosed={() => setClosedReload((n) => n + 1)} />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ---------- Cycle report (filters + results) ---------- */}
              <div style={{ display: pageTab === "report" ? "" : "none" }}>
              {/* ---------- Filters ---------- */}
              <div className="row">
                <div className="col-12">
                  <div className="card tcr-card">
                    <div className="card-header">
                      <h5 className="tcr-title">Report filters</h5>
                      <p className="tcr-subtitle">
                        Choose who the report is for, then set the period.
                      </p>
                    </div>
                    <div className="card-body">
                      <form onSubmit={getData} autoComplete="off">
                        {/* Report for */}
                        <div className="tcr-section">
                          <span className="tcr-label">
                            Report for <span className="text-danger">*</span>
                          </span>
                          <div
                            className="tcr-pills"
                            role="radiogroup"
                            aria-label="Report for"
                          >
                            {FOR_OPTIONS.map((opt) => (
                              <button
                                type="button"
                                key={opt.value}
                                role="radio"
                                aria-checked={reportFor === opt.value}
                                className={`tcr-pill ${reportFor === opt.value ? "active" : ""}`}
                                onClick={() => setReportFor(opt.value)}
                              >
                                <i className={`fas ${opt.icon}`}></i>
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* ID / Type / Season */}
                        <div className="row">
                          <div className="col-md-4 mb-3">
                            <label className="tcr-label">
                              {reportFor === "TAGBOX"
                                ? "TagBox ID"
                                : `${forLabel} ID`}
                            </label>
                            <Select
                              ref={inputCodeRef}
                              options={partyOptions}
                              value={
                                partyOptions.find(
                                  (o) => o.value === selectedCode,
                                ) || null
                              }
                              onChange={(e) => setSelectedCode(e.value)}
                              placeholder="Select..."
                            />
                          </div>

                          <div className="col-md-4 mb-3">
                            <label className="tcr-label">
                              Report type <span className="text-danger">*</span>
                            </label>
                            <select
                              ref={inputRTRef}
                              value={reportType}
                              onChange={getReportType}
                              className="form-select form-control"
                            >
                              {TYPE_OPTIONS.map((t) => (
                                <option key={t.value} value={t.value}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {typeChosen && (
                            <div className="col-md-4 mb-3">
                              <label className="tcr-label">
                                Season{" "}
                                <span className="text-muted fw-normal">
                                  (optional)
                                </span>
                              </label>
                              <select
                                value={season}
                                onChange={(e) => setSeason(e.target.value)}
                                className="form-select form-control"
                              >
                                <option value="">All seasons</option>
                                <option value="Kharif">Kharif</option>
                                <option value="Rabi">Rabi</option>
                                <option value="Mixed">
                                  Mixed (Kharif + Rabi)
                                </option>
                              </select>
                            </div>
                          )}
                        </div>

                        {/* Period inputs (hidden for Rabi / Kharif) */}
                        {useDateFilter &&
                          (isDate || isDates || isMonthly || isYearly) && (
                            <div className="row">
                              {isDate && (
                                <div className={`${dateCol} mb-3`}>
                                  <label className="tcr-label">
                                    Date <span className="text-danger">*</span>
                                  </label>
                                  <DatePicker
                                    {...datePickerProps}
                                    onChange={(date) => setStartDate(date)}
                                    selected={startDate}
                                  />
                                </div>
                              )}

                              {isDates && (
                                <>
                                  <div className={`${dateCol} mb-3`}>
                                    <label className="tcr-label">
                                      From date{" "}
                                      <span className="text-danger">*</span>
                                    </label>
                                    <DatePicker
                                      {...datePickerProps}
                                      onChange={(date) => setStartDate(date)}
                                      selected={startDate}
                                    />
                                  </div>
                                  <div className={`${dateCol} mb-3`}>
                                    <label className="tcr-label">
                                      To date{" "}
                                      <span className="text-danger">*</span>
                                    </label>
                                    <DatePicker
                                      {...datePickerProps}
                                      onChange={(date) => setEndDate(date)}
                                      selected={endDate}
                                    />
                                  </div>
                                </>
                              )}

                              {isMonthly && (
                                <div className={`${dateCol} mb-3`}>
                                  <label className="tcr-label">
                                    Month <span className="text-danger">*</span>
                                  </label>
                                  <select
                                    value={monthly}
                                    onChange={(e) => setMonthly(e.target.value)}
                                    className="form-select form-control"
                                  >
                                    <option value="">Select month</option>
                                    {MONTHS.map((m, i) => (
                                      <option key={i + 1} value={i + 1}>
                                        {m}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              {isYearly && (
                                <div className={`${dateCol} mb-3`}>
                                  <label className="tcr-label">
                                    Year <span className="text-danger">*</span>
                                  </label>
                                  <select
                                    value={yearly}
                                    onChange={(e) => setYearly(e.target.value)}
                                    className="form-select form-control"
                                  >
                                    <option value="">Select year</option>
                                    {Array.from(
                                      {
                                        length:
                                          new Date().getFullYear() - 2024 + 1,
                                      },
                                      (_, i) => {
                                        const year = 2024 + i;
                                        return (
                                          <option key={year} value={year}>
                                            {year}
                                          </option>
                                        );
                                      },
                                    )}
                                  </select>
                                </div>
                              )}
                            </div>
                          )}

                        {!useDateFilter && typeChosen && (
                          <p className="text-muted mb-3" style={{ fontSize: 13 }}>
                            {season} reports include every {season} record, so
                            no date is needed.
                          </p>
                        )}

                        {errMessage && (
                          <div className="tcr-error" role="alert">
                            <i className="fas fa-exclamation-circle"></i>
                            {errMessage}
                          </div>
                        )}

                        <div className="tcr-actions mt-3">
                          <button
                            type="submit"
                            className="btn btn-primary waves-effect waves-light"
                          >
                            <i className="fas fa-search me-1"></i> Get data
                          </button>
                          <button
                            type="button"
                            className="btn btn-light waves-effect"
                            onClick={resetFilters}
                          >
                            Reset
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Results ---------- */}
              <div className="row">
                <div className="col-12">
                  <div className="card tcr-card">
                    <div className="card-body">
                      <ul className="nav tcr-tabs" role="tablist">
                        <li className="nav-item">
                          <a
                            className={`nav-link ${activeMode === "Load" ? "active" : ""}`}
                            href="#loading"
                            role="tab"
                            aria-selected={activeMode === "Load"}
                            onClick={(e) => {
                              e.preventDefault();
                              setActiveMode("Load");
                            }}
                          >
                            <i className="fas fa-arrow-up me-2"></i>Loading
                          </a>
                        </li>
                        <li className="nav-item">
                          <a
                            className={`nav-link ${activeMode === "Unload" ? "active" : ""}`}
                            href="#unloading"
                            role="tab"
                            aria-selected={activeMode === "Unload"}
                            onClick={(e) => {
                              e.preventDefault();
                              setActiveMode("Unload");
                            }}
                          >
                            <i className="fas fa-arrow-down me-2"></i>Unloading
                          </a>
                        </li>
                      </ul>

                      {!loaded && (
                        <div className="tcr-empty">
                          <i className="fas fa-table"></i>
                          <h5>No report yet</h5>
                          <p className="mb-0">
                            Set your filters above and select Get data to see
                            loading and unloading history.
                          </p>
                        </div>
                      )}

                      <div
                        className="tab-content"
                        style={{ display: loaded ? "block" : "none" }}
                      >
                        <div
                          className="tab-pane"
                          style={{
                            display: activeMode === "Load" ? "block" : "none",
                          }}
                        >
                          <div className="table-responsive">
                            <table
                              ref={loadingTableRef}
                              className="table table-hover table-bordered dt-responsive nowrap w-100 tcr-table"
                            >
                              <thead>
                                <tr>
                                  <th>Sl No</th>
                                  <th>Tag Box ID</th>
                                  <th>From Code</th>
                                  <th>To Code</th>
                                  <th>Internal ID</th>
                                  <th>Load Date &amp; Time</th>
                                  <th>Cycle No</th>
                                  <th>Cycle Completed</th>
                                </tr>
                              </thead>
                              <tbody></tbody>
                            </table>
                          </div>
                        </div>

                        <div
                          className="tab-pane"
                          style={{
                            display: activeMode === "Unload" ? "block" : "none",
                          }}
                        >
                          <div className="table-responsive">
                            <table
                              ref={unloadingTableRef}
                              className="table table-hover table-bordered dt-responsive nowrap w-100 tcr-table"
                            >
                              <thead>
                                <tr>
                                  <th>Sl No</th>
                                  <th>Tag Box ID</th>
                                  <th>From Code</th>
                                  <th>To Code</th>
                                  <th>Internal ID</th>
                                  <th>Unload Date &amp; Time</th>
                                  <th>Cycle No</th>
                                  <th>Cycle Completed</th>
                                </tr>
                              </thead>
                              <tbody></tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default TagCycleReports;
