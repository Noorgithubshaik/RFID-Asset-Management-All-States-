import React, { useState, useEffect, useRef } from "react";
import "../../assets/css/admin-page-theme.css";
import $ from "jquery";
import axios from "axios";
import { format } from "date-fns";
import { can } from "./../../common/permissions.js";
import ModalPortal from "./../../common/ModalPortal.js";

import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";

import SideMenu from "./../../includes/oemadmin/sidemenu";
import TopMenu from "./../../includes/oemadmin/topbar.js";

// =====================================================================
// Tags History - every row of the `tagsassignedhistory` table.
// Data comes from POST /tagsHistoryRoutes/getPaginatedTagsHistory
// (backend code: backend/TagsHistory_API.txt).
// =====================================================================

// FromPartyType / ToPartyType values -> readable names
const PARTY_LABELS = {
  DEPT: "Department",
  RM: "Rice Mill",
  GD: "Buffer Godown/FCI",
  ML: "MLS Point",
  FPS: "Fair Price Shop",
};

const PARTY_OPTIONS = [
  { value: "", label: "All party types" },
  ...Object.keys(PARTY_LABELS).map((k) => ({ value: k, label: PARTY_LABELS[k] })),
];

const pageStyles = `
  .tgh-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .tgh-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px; }
  .tgh-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .tgh-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .tgh-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .tgh-actions { display: flex; align-items: flex-end; gap: 10px; height: 100%; }
  .tgh-error { display: flex; align-items: center; gap: 8px; color: #b42318; background: #fef3f2; border: 1px solid #fecdca;
    border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 16px; }
  .tgh-table thead th { background: #f8f9fa; color: #374151; font-weight: 600; font-size: 13px; white-space: nowrap; }
  .tgh-table tbody td { font-size: 13px; vertical-align: middle; white-space: nowrap; }
  .tgh-muted { color: #9ca3af; }
  .tgh-party small { display: block; color: #6b7280; font-size: 11.5px; }
  .tgh-badge { display: inline-block; padding: 2px 8px; border-radius: 12px; font-size: 12px; font-weight: 600; }
  .tgh-badge.load { background: #ecfdf3; color: #067647; }
  .tgh-badge.unload { background: #fff4ed; color: #b93815; }
  .tgh-badge.other { background: #f2f4f7; color: #475467; }
  .tgh-cycle { display: inline-block; min-width: 28px; text-align: center; padding: 2px 8px; border-radius: 12px;
    background: #eef2ff; color: #3b4cca; font-weight: 600; font-size: 12px; }
  .tgh-row-btn { border: 1px solid #d0d5dd; background: #fff; border-radius: 6px; padding: 2px 8px; font-size: 12px; margin-right: 4px; }
  .tgh-row-btn:hover { border-color: #2f5bd3; color: #2f5bd3; }
  .tgh-row-btn.del:hover { border-color: #d92d20; color: #d92d20; }
  .tgh-ok { display: flex; align-items: center; gap: 8px; color: #067647; background: #ecfdf3; border: 1px solid #abefc6;
    border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 16px; }
  .tgh-modal-back { position: fixed; inset: 0; background: rgba(16,24,40,.45); z-index: 1060; display: flex;
    align-items: flex-start; justify-content: center; overflow-y: auto; padding: 24px 12px; }
  /* margin: auto = centred when it fits, top-aligned and scrollable when taller than the window */
  .tgh-modal { background: #fff; border-radius: 12px; width: 100%; max-width: 760px; margin: auto; box-shadow: 0 20px 48px rgba(16,24,40,.25); }
  .tgh-modal-head { display: flex; justify-content: space-between; align-items: center; padding: 16px 24px; border-bottom: 1px solid #e9ecef; }
  .tgh-modal-head h5 { margin: 0; font-size: 17px; font-weight: 700; }
  .tgh-modal-body { padding: 20px 24px; }
  .tgh-modal-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 14px 24px; border-top: 1px solid #e9ecef; }
  .tgh-req { color: #d92d20; }
`;

// empty add / edit form
const EMPTY_FORM = {
  TagBoxID: "", InternalID1: "", cmr_transaction_id: "", LoadType: "",
  FromPartyType: "", FromCode: "", ToPartyType: "", ToCode: "",
  LoadDateTime: "", UnLoadDateTime: "", Season: "", CycleNo: "", CycleCompletedDate: "",
};

// "yyyy-MM-ddTHH:mm" for <input type="datetime-local"> (browser's local time = IST)
const toLocalInput = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return isNaN(d) ? "" : format(d, "yyyy-MM-dd'T'HH:mm");
};
const toLocalDateInput = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return isNaN(d) ? "" : format(d, "yyyy-MM-dd");
};
// local input -> ISO (UTC), the way tagsassignedhistory stores dates
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);

// values from the database are put into HTML, so escape them first
const esc = (v) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const dash = '<span class="tgh-muted">—</span>';
const text = (v) => (v === null || v === undefined || v === "" ? dash : esc(v));

function TagsHistory() {
  const API_HOST = localStorage.getItem("API_HOST");
  const API_PORT = localStorage.getItem("API_PORT");
  // the saved DATE_FORMAT includes a time ("dd-MM-yyyy kk:mm:ss"), so keep
  // only its date part; the time is added once below in 12-hour form
  const DATE_FORMAT =
    (localStorage.getItem("DATE_FORMAT") || "dd-MM-yyyy").split(" ")[0] || "dd-MM-yyyy";

  const tableElRef = useRef(null);
  const dataTableRef = useRef(null);

  // filter form values
  const [partyType, setPartyType] = useState("");
  const [season, setSeason] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [filterError, setFilterError] = useState("");

  // filters actually sent to the API (updated on Apply / Reset)
  const appliedFiltersRef = useRef({});

  const [loadError, setLoadError] = useState("");

  // add / edit / delete (Roles & Permissions > Tags History)
  const canAdd = can("TagsHistory", "add");
  const canEdit = can("TagsHistory", "edit");
  const canDelete = can("TagsHistory", "delete");
  const showActions = canEdit || canDelete;

  const [editing, setEditing] = useState(null); // null = closed, 0 = new record, SlNo = edit
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const rowActionRef = useRef(null); // latest handler for the buttons DataTables draws

  const apiBase = `http://${API_HOST}:${API_PORT}/tagsHistoryRoutes`;
  const errorText = (e, fallback) =>
    e?.response?.data?.message || (e?.response ? fallback : "Could not reach the server. Check that the backend is running.");

  const openNew = () => {
    setForm(EMPTY_FORM);
    setFormError("");
    setEditing(0);
  };

  const openEdit = (row) => {
    setForm({
      TagBoxID: row.TagBoxID || "",
      InternalID1: row.InternalID1 || "",
      cmr_transaction_id: row.cmr_transaction_id || "",
      LoadType: row.LoadType || "",
      FromPartyType: row.FromPartyType || "",
      FromCode: row.FromCode || "",
      ToPartyType: row.ToPartyType || "",
      ToCode: row.ToCode || "",
      LoadDateTime: toLocalInput(row.LoadDateTime),
      UnLoadDateTime: toLocalInput(row.UnLoadDateTime),
      Season: row.Season || "",
      CycleNo: row.CycleNo === null || row.CycleNo === undefined ? "" : String(row.CycleNo),
      CycleCompletedDate: toLocalDateInput(row.CycleCompletedDate),
    });
    setFormError("");
    setEditing(row.SlNo);
  };

  const closeForm = () => {
    if (!saving) setEditing(null);
  };

  const reloadTable = () => {
    if (dataTableRef.current) dataTableRef.current.ajax.reload(null, false);
  };

  const saveForm = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!form.InternalID1.trim()) return setFormError("Tag ID is required.");
    if (!form.LoadDateTime) return setFormError("Load date and time is required.");
    if (!form.FromCode.trim() && !form.ToCode.trim()) return setFormError("Enter at least a From or a To party.");
    if ((form.FromCode.trim() && !form.FromPartyType) || (form.ToCode.trim() && !form.ToPartyType)) {
      return setFormError("Choose the party type for every party code.");
    }
    if (form.UnLoadDateTime && form.UnLoadDateTime < form.LoadDateTime) {
      return setFormError("Unload time must be after the load time.");
    }
    const body = {
      ...form,
      LoadDateTime: fromLocalInput(form.LoadDateTime),
      UnLoadDateTime: fromLocalInput(form.UnLoadDateTime),
      CycleCompletedDate: form.CycleCompletedDate ? new Date(`${form.CycleCompletedDate}T00:00:00`).toISOString() : null,
    };
    setSaving(true);
    try {
      const url = editing ? `${apiBase}/updateHistory/${editing}` : `${apiBase}/createHistory`;
      const r = await axios.post(url, body);
      setNotice(r.data?.message || "Saved");
      setEditing(null);
      reloadTable();
    } catch (err) {
      setFormError(errorText(err, "Unable to save the record."));
    } finally {
      setSaving(false);
    }
  };

  const deleteRow = async (row) => {
    const label = row.TagBoxID ? `tag box ${row.TagBoxID}` : `tag ${row.InternalID1 || ""}`;
    if (!window.confirm(`Delete history record #${row.SlNo} (${label})? This cannot be undone.`)) return;
    try {
      const r = await axios.post(`${apiBase}/deleteHistory/${row.SlNo}`);
      setNotice(r.data?.message || "Deleted");
      reloadTable();
    } catch (err) {
      setNotice("");
      setLoadError(errorText(err, "Unable to delete the record."));
    }
  };

  rowActionRef.current = (action, row) => {
    setNotice("");
    if (action === "edit") openEdit(row);
    if (action === "delete") deleteRow(row);
  };

  const formatDateTime = (data) => {
    if (!data) return dash;
    const d = new Date(data);
    return isNaN(d) ? dash : format(d, DATE_FORMAT + " hh:mm:ss a");
  };

  const formatDateOnly = (data) => {
    if (!data) return dash;
    const d = new Date(data);
    return isNaN(d) ? dash : format(d, DATE_FORMAT);
  };

  // "Rice Mill" + code + name, on two lines
  const renderParty = (type, code, name) => {
    if (!type && !code) return dash;
    // the handheld app writes MLS points as "MS" and fair price shops as "FP"
    const label = PARTY_LABELS[type] || { MS: "MLS Point", FP: "Fair Price Shop" }[type] || type || "";
    return (
      `<div class="tgh-party">${code ? `<strong>${esc(code)}</strong>` : dash}` +
      `${name ? ` - ${esc(name)}` : ""}` +
      `${label ? `<small>${esc(label)}</small>` : ""}</div>`
    );
  };

  useEffect(() => {
    $.fn.dataTable.ext.errMode = "none"; // errors are shown in the page instead of an alert

    const $table = $(tableElRef.current).DataTable({
      processing: true,
      serverSide: true,
      paging: true,
      searching: true,
      searchDelay: 500, // wait for typing to pause instead of querying on every key
      order: [[0, "desc"]],
      language: {
        search: "Search:",
        searchPlaceholder: "Tag box, tag ID, code...",
        emptyTable: "No tag history found",
        zeroRecords: "No matching records found",
        processing: "Loading...",
      },
      ajax: {
        url: `http://${API_HOST}:${API_PORT}/tagsHistoryRoutes/getPaginatedTagsHistory`,
        type: "POST",
        contentType: "application/json",
        data: function (d) {
          const f = appliedFiltersRef.current;
          if (f.PartyType) d.PartyType = f.PartyType;
          if (f.Season) d.Season = f.Season;
          if (f.FromDate && f.ToDate) {
            d.FromDate = f.FromDate;
            d.ToDate = f.ToDate;
          }
          return JSON.stringify(d);
        },
        dataSrc: (json) => (json && Array.isArray(json.data) ? json.data : []),
      },
      columns: [
        { data: "SlNo", render: (data) => text(data) },
        {
          data: "TagBoxID",
          render: (data) => (data ? `<strong>${esc(data)}</strong>` : dash),
        },
        { data: "InternalID1", render: (data) => text(data) },
        { data: "cmr_transaction_id", render: (data) => text(data) },
        {
          data: "LoadType",
          render: (data) => {
            if (!data) return dash;
            const cls = data === "Load" ? "load" : data === "Unload" ? "unload" : "other";
            return `<span class="tgh-badge ${cls}">${esc(data)}</span>`;
          },
        },
        {
          data: "FromCode",
          render: (data, type, row) => renderParty(row.FromPartyType, row.FromCode, row.FromName),
        },
        {
          data: "ToCode",
          render: (data, type, row) => renderParty(row.ToPartyType, row.ToCode, row.ToName),
        },
        { data: "LoadDateTime", render: (data) => formatDateTime(data) },
        { data: "UnLoadDateTime", render: (data) => formatDateTime(data) },
        { data: "Season", render: (data) => text(data) },
        {
          data: "CycleNo",
          render: (data) =>
            data !== null && data !== undefined && data !== ""
              ? `<span class="tgh-cycle">${esc(data)}</span>`
              : dash,
        },
        { data: "CycleCompletedDate", render: (data) => formatDateOnly(data) },
        ...(showActions
          ? [{
              data: null,
              orderable: false,
              searchable: false,
              render: () =>
                (canEdit ? '<button type="button" class="tgh-row-btn" data-act="edit" title="Edit"><i class="fa fa-pen"></i> Edit</button>' : "") +
                (canDelete ? '<button type="button" class="tgh-row-btn del" data-act="delete" title="Delete"><i class="fa fa-trash"></i></button>' : ""),
            }]
          : []),
      ],
    });

    // Edit / Delete buttons inside the rows DataTables draws
    $(tableElRef.current).on("click", "button[data-act]", function () {
      const row = $table.row($(this).closest("tr")).data();
      if (row && rowActionRef.current) rowActionRef.current($(this).attr("data-act"), row);
    });

    // xhr.dt fires after every request; json is null when the request failed
    $table.on("xhr.dt", (e, settings, json, xhr) => {
      if (json && Array.isArray(json.data)) {
        setLoadError("");
        return;
      }
      if (xhr && xhr.status === 404) {
        setLoadError(
          "The Tags History API was not found on the server. Add the code from backend/TagsHistory_API.txt and restart the backend.",
        );
      } else if (xhr && xhr.status === 0) {
        setLoadError("Could not reach the server. Check that the backend is running.");
      } else {
        const msg = xhr && xhr.responseJSON && xhr.responseJSON.error;
        setLoadError(`Could not load Tags History${msg ? `: ${msg}` : ""}.`);
      }
    });

    dataTableRef.current = $table;
    return () => {
      $table.off("xhr.dt");
      $(tableElRef.current).off("click", "button[data-act]");
      $table.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      PartyType: partyType,
      Season: season.trim(),
      FromDate: fromDate,
      ToDate: toDate,
    };
    if (dataTableRef.current) dataTableRef.current.ajax.reload();
  };

  const resetFilters = () => {
    setPartyType("");
    setSeason("");
    setFromDate("");
    setToDate("");
    setFilterError("");
    appliedFiltersRef.current = {};
    if (dataTableRef.current) {
      dataTableRef.current.search("").order([0, "desc"]).ajax.reload();
    }
  };

  return (
    <div>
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
                    <h4 className="mb-0 font-size-18">Tags History</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">Tags &amp; Assignments</li>
                        <li className="breadcrumb-item active">Tags History</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Filters ---------- */}
              <div className="card tgh-card">
                <div className="card-header">
                  <h5 className="tgh-title">Tags assigned history</h5>
                  <p className="tgh-subtitle">
                    Every load / unload of tags and tag boxes. Filters are optional.
                  </p>
                </div>
                <div className="card-body">
                  <form onSubmit={applyFilters}>
                    <div className="row g-3">
                      <div className="col-md-3">
                        <label className="tgh-label" htmlFor="tgh-party">Party type</label>
                        <select
                          id="tgh-party"
                          className="form-select"
                          value={partyType}
                          onChange={(e) => setPartyType(e.target.value)}
                        >
                          {PARTY_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-md-2">
                        <label className="tgh-label" htmlFor="tgh-season">Season</label>
                        {/* seasons are saved as codes such as KMS-26 */}
                        <input
                          id="tgh-season"
                          type="text"
                          className="form-control"
                          placeholder="e.g. KMS-26"
                          value={season}
                          onChange={(e) => setSeason(e.target.value)}
                        />
                      </div>
                      <div className="col-md-2">
                        <label className="tgh-label" htmlFor="tgh-from">From date</label>
                        <input
                          id="tgh-from"
                          type="date"
                          className="form-control"
                          value={fromDate}
                          onChange={(e) => setFromDate(e.target.value)}
                        />
                      </div>
                      <div className="col-md-2">
                        <label className="tgh-label" htmlFor="tgh-to">To date</label>
                        <input
                          id="tgh-to"
                          type="date"
                          className="form-control"
                          value={toDate}
                          onChange={(e) => setToDate(e.target.value)}
                        />
                      </div>
                      <div className="col-md-3">
                        <div className="tgh-actions">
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
                      <div className="tgh-error mt-3 mb-0" role="alert">
                        <i className="fas fa-exclamation-circle"></i>
                        {filterError}
                      </div>
                    )}
                  </form>
                </div>
              </div>

              {/* ---------- Table ---------- */}
              <div className="card tgh-card">
                {canAdd && (
                  <div className="card-header d-flex justify-content-between align-items-center">
                    <div>
                      <h5 className="tgh-title">Records</h5>
                      <p className="tgh-subtitle">Add a movement the reader missed, or correct one.</p>
                    </div>
                    <button type="button" className="btn btn-primary" onClick={() => { setNotice(""); openNew(); }}>
                      <i className="fa fa-plus me-1"></i> Add record
                    </button>
                  </div>
                )}
                <div className="card-body">
                  {notice && (
                    <div className="tgh-ok" role="status">
                      <i className="fas fa-check-circle"></i>
                      {notice}
                    </div>
                  )}
                  {loadError && (
                    <div className="tgh-error" role="alert">
                      <i className="fas fa-exclamation-circle"></i>
                      {loadError}
                    </div>
                  )}
                  {/* DataTables moves the <table> into its own wrapper divs, so the
                      table gets a container React never re-renders; the error
                      banner above is inserted next to this div, not the table */}
                  <div>
                    <table
                      ref={tableElRef}
                      className="table table-bordered tgh-table w-100"
                    >
                      <thead>
                        <tr>
                          <th>Sl No</th>
                          <th>Tag Box ID</th>
                          <th>Tag ID</th>
                          <th>CMR Transaction ID</th>
                          <th>Load Type</th>
                          <th>From</th>
                          <th>To</th>
                          <th>Load Date Time</th>
                          <th>Unload Date Time</th>
                          <th>Season</th>
                          <th>Cycle No</th>
                          <th>Cycle Completed Date</th>
                          {showActions && <th>Actions</th>}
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
      <div className="rightbar-overlay"></div>

      {/* ---------- Add / edit form ---------- */}
      {editing !== null && (
        <ModalPortal>
        <style>{pageStyles}</style>
        <div className="tgh-modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) closeForm(); }}>
          <form className="tgh-modal" onSubmit={saveForm} role="dialog" aria-modal="true" aria-labelledby="tgh-form-title">
            <div className="tgh-modal-head">
              <h5 id="tgh-form-title">{editing ? `Edit history record #${editing}` : "Add history record"}</h5>
              <button type="button" className="btn-close" aria-label="Close" onClick={closeForm}></button>
            </div>
            <div className="tgh-modal-body">
              {formError && (
                <div className="tgh-error" role="alert">
                  <i className="fas fa-exclamation-circle"></i>
                  {formError}
                </div>
              )}
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="tgh-label" htmlFor="f-tag">Tag ID (internal RFID) <span className="tgh-req">*</span></label>
                  <input id="f-tag" className="form-control" maxLength={100} required value={form.InternalID1}
                    onChange={(e) => setForm({ ...form, InternalID1: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="tgh-label" htmlFor="f-box">Tag box ID</label>
                  <input id="f-box" className="form-control" maxLength={20} value={form.TagBoxID}
                    onChange={(e) => setForm({ ...form, TagBoxID: e.target.value })} />
                </div>
                <div className="col-md-3">
                  <label className="tgh-label" htmlFor="f-load">Load type</label>
                  <select id="f-load" className="form-select" value={form.LoadType}
                    onChange={(e) => setForm({ ...form, LoadType: e.target.value })}>
                    <option value="">—</option>
                    <option value="Load">Load</option>
                    <option value="Unload">Unload</option>
                    <option value="Assign">Assign (box to department / rice mill)</option>
                  </select>
                </div>

                {["From", "To"].map((side) => (
                  <React.Fragment key={side}>
                    <div className="col-md-3">
                      <label className="tgh-label" htmlFor={`f-${side}-type`}>{side} party type</label>
                      <select id={`f-${side}-type`} className="form-select" value={form[`${side}PartyType`]}
                        onChange={(e) => setForm({ ...form, [`${side}PartyType`]: e.target.value })}>
                        <option value="">—</option>
                        {Object.keys(PARTY_LABELS).map((k) => (
                          <option key={k} value={k}>{PARTY_LABELS[k]}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="tgh-label" htmlFor={`f-${side}-code`}>{side} code</label>
                      <input id={`f-${side}-code`} className="form-control" maxLength={20}
                        placeholder={form[`${side}PartyType`] === "DEPT" ? "Department ID" : "PCC code"}
                        value={form[`${side}Code`]}
                        onChange={(e) => setForm({ ...form, [`${side}Code`]: e.target.value })} />
                    </div>
                  </React.Fragment>
                ))}

                <div className="col-md-6">
                  <label className="tgh-label" htmlFor="f-loaddt">Load date &amp; time <span className="tgh-req">*</span></label>
                  <input id="f-loaddt" type="datetime-local" className="form-control" required value={form.LoadDateTime}
                    onChange={(e) => setForm({ ...form, LoadDateTime: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="tgh-label" htmlFor="f-unloaddt">Unload date &amp; time</label>
                  <input id="f-unloaddt" type="datetime-local" className="form-control" value={form.UnLoadDateTime}
                    onChange={(e) => setForm({ ...form, UnLoadDateTime: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tgh-label" htmlFor="f-cmr">CMR transaction ID</label>
                  <input id="f-cmr" className="form-control" maxLength={50} value={form.cmr_transaction_id}
                    onChange={(e) => setForm({ ...form, cmr_transaction_id: e.target.value })} />
                </div>
                <div className="col-md-2">
                  <label className="tgh-label" htmlFor="f-season">Season</label>
                  <input id="f-season" className="form-control" maxLength={20} placeholder="KMS-26" value={form.Season}
                    onChange={(e) => setForm({ ...form, Season: e.target.value })} />
                </div>
                <div className="col-md-2">
                  <label className="tgh-label" htmlFor="f-cycle">Cycle no</label>
                  <input id="f-cycle" type="number" min="0" step="1" className="form-control" value={form.CycleNo}
                    onChange={(e) => setForm({ ...form, CycleNo: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="tgh-label" htmlFor="f-cycledone">Cycle completed date</label>
                  <input id="f-cycledone" type="date" className="form-control" value={form.CycleCompletedDate}
                    onChange={(e) => setForm({ ...form, CycleCompletedDate: e.target.value })} />
                </div>
              </div>
              <p className="tgh-subtitle mt-3 mb-0">Party codes are checked against this state's departments, rice mills, godowns, MLS points and fair price shops.</p>
            </div>
            <div className="tgh-modal-foot">
              <button type="button" className="btn btn-light" onClick={closeForm} disabled={saving}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : editing ? "Save changes" : "Add record"}
              </button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}

export default TagsHistory;
