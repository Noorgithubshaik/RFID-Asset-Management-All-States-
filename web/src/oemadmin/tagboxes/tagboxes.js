import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import $ from "jquery";
import Helmet from "react-helmet";

import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";

import "../../assets/css/admin-page-theme.css";

import SideMenu from "../../includes/oemadmin/sidemenu";
import TopMenu from "../../includes/oemadmin/topbar.js";
import { can } from "../../common/permissions.js";
import { loadPartyNames, renderParty } from "../../common/partyNames.js";

// =====================================================================
// Tag Boxes - every row of the tagboxs table (assigned or not).
// List:  GET tagBoxRoutes/getPaginatedTagBoxesRM  (page, limit, search,
//        optional AssignedDeptStatus) - no AssignedDeptStatus = all boxes
// Tags:  GET tagsDatasRoutes/getTagsByTagBoxID/:box
// Cards: GET tagsDatasRoutes/getTagBoxSummary
// =====================================================================

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const dash = '<span class="tbx-muted">-</span>';
// getTagBoxesAll sends "YYYY-MM-DD HH:mm:ss" as stored: shown as is, no timezone shift
const CLOCK = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/;
const dateText = (d) => {
  if (!d) return dash;
  const m = CLOCK.exec(String(d));
  if (m) {
    const h = Number(m[4]);
    return `${m[3]}/${m[2]}/${m[1]}, ${h % 12 || 12}:${m[5]}:${m[6]} ${h >= 12 ? "pm" : "am"}`;
  }
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? esc(d) : esc(t.toLocaleString("en-IN"));
};
const on = (v) => String(v ?? "") === "1";
const badge = (yes, a, b) =>
  `<span class="tbx-badge ${yes ? "is-on" : "is-off"}">${yes ? a : b}</span>`;
const status = (v) => badge(on(v), "Assigned", "Pending");

// where the box is now (the furthest stage reached)
const stageOf = (r) => {
  if (on(r.RSAssignedStatus)) return "Fair Price Shop";
  if (on(r.MLSAssignedStatus)) return "MLS Point";
  if (on(r.FCIAssignedStatus)) return "Buffer Godown";
  if (on(r.AssignedRiceMillStatus)) return "Rice Mill";
  if (on(r.AssignedDeptStatus)) return "Department";
  return "In store";
};

const STAGE_FILTERS = [
  { value: "", label: "All tag boxes" },
  { value: "store", label: "In store (not assigned)" },
  { value: "dept", label: "At Department" },
  { value: "ricemill", label: "At Rice Mill" },
  { value: "godown", label: "At Buffer Godown" },
  { value: "mls", label: "At MLS Point" },
  { value: "fps", label: "At Fair Price Shop" },
];

// every column of the tagboxs table (getTagBoxesAll). A server without that
// API yet falls back to getPaginatedTagBoxesRM (Department / Rice Mill only).
const ALL_API = "tagBoxRoutes/getTagBoxesAll";
const OLD_API = "tagBoxRoutes/getPaginatedTagBoxesRM";
let useOldApi = false;

const pageStyles = `
  .tbx-card { border: 0; border-radius: 12px; box-shadow: 0 2px 10px rgba(16,24,40,.06); margin-bottom: 18px; }
  .tbx-stat { display: flex; align-items: center; justify-content: space-between; padding: 16px 18px; }
  .tbx-stat small { display: block; color: #667085; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
  .tbx-stat h4 { margin: 4px 0 0; font-weight: 700; color: #101828; }
  .tbx-stat i { font-size: 30px; color: #2e5bba; opacity: .85; }
  .tbx-filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; margin-bottom: 12px; }
  .tbx-filters .form-select, .tbx-filters .btn { height: 38px; }
  .tbx-filters .btn-light { display: inline-flex; align-items: center; }
  .tbx-export-host { margin-left: auto; display: flex; align-items: center; min-height: 38px; }
  .tbx-export-host .btn { height: 34px; }
  .tbx-filters label { font-size: 13px; font-weight: 600; color: #374151; display: block; margin-bottom: 4px; }
  .tbx-table thead th { background: #203b70 !important; color: #fff !important; font-size: 12px; text-transform: uppercase; white-space: nowrap; }
  .tbx-table tbody td { font-size: 13px; vertical-align: middle; }
  .tbx-table td.td-party { min-width: 180px; max-width: 280px; white-space: normal; }
  .tbx-muted { color: #98a2b3; }
  .tbx-badge { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; }
  .tbx-badge.is-on { background: #e7f8ef; color: #05603a; }
  .tbx-badge.is-off { background: #fff4d6; color: #7a4a00; }
  .tbx-stage { display: inline-block; padding: 3px 9px; border-radius: 6px; font-size: 11.5px; font-weight: 700; background: #eef4ff; color: #2e5bba; }
  .tag-party { font-size: 12.5px; line-height: 1.35; color: #344054; }
  .tag-party strong { color: #101828; }
  .tbx-error { background: #fdecec; color: #912018; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; }
  .tbx-modal-backdrop { position: fixed; inset: 0; background: rgba(16,24,40,.45); z-index: 1055; display: flex; align-items: flex-start; justify-content: center; padding: 40px 12px; overflow: auto; }
  .tbx-modal { background: #fff; border-radius: 12px; width: 100%; max-width: 860px; box-shadow: 0 20px 50px rgba(16,24,40,.25); }
  .tbx-modal-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 18px; border-bottom: 1px solid #eaecf0; }
  .tbx-modal-body { padding: 16px 18px; }
  .tbx-counts { display: flex; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
  .tbx-counts div { flex: 1; min-width: 120px; background: #f8fafc; border-radius: 8px; padding: 10px 12px; }
  .tbx-counts small { color: #667085; font-size: 12px; display: block; }
  .tbx-counts b { font-size: 18px; }
  [data-theme="dark"] .tbx-stat h4, [data-theme="dark"] .tag-party strong { color: #fff; }
  [data-theme="dark"] .tag-party { color: #c7d2e6; }
  [data-theme="dark"] .tbx-modal { background: #1b2740; color: #dbe5f5; }
  [data-theme="dark"] .tbx-counts div { background: #22314f; }
`;

function TagBoxes() {
  const API_HOST = localStorage.getItem("API_HOST");
  const API_PORT = localStorage.getItem("API_PORT");
  const BASE = `http://${API_HOST}:${API_PORT}`;

  const tableRef = useRef(null);
  const dtRef = useRef(null);
  const stageRef = useRef("");
  const viewTableRef = useRef(null);

  const [stage, setStage] = useState("");
  const [summary, setSummary] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [viewBox, setViewBox] = useState(null);
  const [viewCounts, setViewCounts] = useState(null);

  const canView = can("TagBoxes", "view");

  const loadSummary = () =>
    axios
      .get(`${BASE}/tagsDatasRoutes/getTagBoxSummary`)
      .then((res) => setSummary(res.data?.data ?? res.data ?? {}))
      .catch(() => setSummary({}));

  // ---------- main table ----------
  useEffect(() => {
    loadSummary();
    $.fn.dataTable.ext.errMode = "console";

    const table = $(tableRef.current).DataTable({
      processing: true,
      serverSide: true,
      searching: true,
      ordering: false,
      paging: true,
      responsive: false,
      autoWidth: false,
      searchDelay: 500,
      pageLength: 10,
      lengthMenu: [[10, 25, 50, 100], [10, 25, 50, 100]],
      language: {
        search: "Search:",
        searchPlaceholder: "Tag box or place code",
        emptyTable: "No tag boxes found",
        zeroRecords: "No matching tag boxes",
        processing: "Loading tag boxes...",
      },
      // also used by the Excel / PDF / Print buttons (start / length change)
      ajax: function (d, callback) {
        const limit = d.length > 0 ? d.length : 1000;
        const params = { page: Math.floor(d.start / limit) + 1, limit };
        const search = d.search?.value?.trim();
        if (search) params.search = search;

        const request = (old) => {
          const p = { ...params };
          if (stageRef.current) {
            // old API: only "assigned to a department or not"
            if (old) p.AssignedDeptStatus = stageRef.current === "store" ? "0" : "1";
            else p.stage = stageRef.current;
          }
          return axios.get(`${BASE}/${old ? OLD_API : ALL_API}`, { params: p, skipErrorLog: !old });
        };

        request(useOldApi)
          .catch((err) => {
            // new API not on the server yet: use the old one from now on
            if (!useOldApi && err.response?.status === 404 && !err.response?.data?.success) {
              useOldApi = true;
              return request(true);
            }
            throw err;
          })
          .then((res) => {
            const json = res.data || {};
            const rows = Array.isArray(json.data) ? json.data : [];
            const total = Number(json.pagination?.totalRecords ?? rows.length);
            setLoadError("");
            callback({ draw: d.draw, recordsTotal: total, recordsFiltered: total, data: rows });
          })
          .catch((err) => {
            // the old API answers 404 when nothing matches
            if (err.response?.status !== 404) {
              setLoadError(err.response?.data?.message || err.message || "Unable to load tag boxes");
            }
            callback({ draw: d.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
          });
      },
      columns: [
        { data: null, render: (x, t, r, meta) => meta.row + meta.settings._iDisplayStart + 1 },
        { data: "TagBoxCode", defaultContent: "", render: (v) => (v ? `<strong>${esc(v)}</strong>` : dash) },
        { data: "TagsCount", defaultContent: "", render: (v) => esc(v ?? 0) },
        { data: "TagBoxedDate", defaultContent: "", render: dateText },
        { data: null, render: (x, t, r) => `<span class="tbx-stage">${stageOf(r)}</span>` },
        { data: "DepartmentID", defaultContent: "", className: "td-party", render: (v) => renderParty("dept", v) || dash },
        { data: "AssinedDeptDate", defaultContent: "", render: dateText },
        { data: "AssignedDeptStatus", defaultContent: "", render: status },
        { data: "RicemillID", defaultContent: "", className: "td-party", render: (v) => renderParty("ricemill", v) || dash },
        { data: "AssignedRiceMillDate", defaultContent: "", render: dateText },
        { data: "AssignedRiceMillStatus", defaultContent: "", render: status },
        { data: "FCIID", defaultContent: "", className: "td-party", render: (v) => renderParty("godown", v) || dash },
        { data: "DateAssignedFCI", defaultContent: "", render: dateText },
        { data: "FCIAssignedStatus", defaultContent: "", render: status },
        { data: "MSID", defaultContent: "", className: "td-party", render: (v) => renderParty("mls", v) || dash },
        { data: "DateAssignedMLS", defaultContent: "", render: dateText },
        { data: "MLSAssignedStatus", defaultContent: "", render: status },
        { data: "RationShopID", defaultContent: "", className: "td-party", render: (v) => renderParty("fps", v) || dash },
        { data: "DateAssignedRS", defaultContent: "", render: dateText },
        { data: "RSAssignedStatus", defaultContent: "", render: status },
        {
          data: null,
          visible: canView,
          render: (x, t, r) =>
            r.TagBoxCode
              ? `<button type="button" class="btn btn-sm btn-outline-primary tbx-view" data-box="${esc(r.TagBoxCode)}"><i class="bx bx-show"></i> View Tags</button>`
              : "",
        },
      ],
    });

    $(tableRef.current).on("click", ".tbx-view", function () {
      setViewBox($(this).attr("data-box"));
    });

    dtRef.current = table;

    // names arrive after the first rows: draw the cells again, no new request
    let alive = true;
    loadPartyNames(BASE).then(() => {
      if (!alive || !dtRef.current) return;
      try {
        dtRef.current.rows().invalidate("data");
      } catch (e) {
        // table already destroyed
      }
    });

    return () => {
      alive = false;
      $(tableRef.current).off("click", ".tbx-view");
      table.destroy();
      dtRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const applyStage = (value) => {
    setStage(value);
    stageRef.current = value;
    if (dtRef.current) dtRef.current.ajax.reload();
  };

  const refresh = () => {
    loadSummary();
    if (dtRef.current) dtRef.current.ajax.reload(null, false);
  };

  // ---------- View Tags pop-up ----------
  useEffect(() => {
    if (!viewBox || !viewTableRef.current) return undefined;
    setViewCounts(null);

    axios
      .get(`${BASE}/tagsDatasRoutes/getTagsByTagBoxID/${encodeURIComponent(viewBox)}`, { params: { page: 1, limit: 100000 } })
      .then((res) => {
        const rows = Array.isArray(res.data?.data) ? res.data.data : [];
        const active = rows.filter((r) => Number(r.Status) === 1).length;
        setViewCounts({ total: Number(res.data?.pagination?.totalRecords ?? rows.length), active, inactive: rows.length - active });
      })
      .catch(() => setViewCounts({ total: 0, active: 0, inactive: 0 }));

    const el = viewTableRef.current;
    const table = $(el).DataTable({
      processing: true,
      serverSide: true,
      searching: true,
      ordering: false,
      paging: true,
      pageLength: 10,
      language: { search: "Search:", emptyTable: "No tags in this box", processing: "Loading tags..." },
      ajax: function (d, callback) {
        const limit = d.length > 0 ? d.length : 1000;
        const params = { page: Math.floor(d.start / limit) + 1, limit };
        if (d.search?.value) params.search = d.search.value;
        axios
          .get(`${BASE}/tagsDatasRoutes/getTagsByTagBoxID/${encodeURIComponent(viewBox)}`, { params })
          .then((res) => {
            const rows = Array.isArray(res.data?.data) ? res.data.data : [];
            const total = Number(res.data?.pagination?.totalRecords ?? rows.length);
            callback({ draw: d.draw, recordsTotal: total, recordsFiltered: total, data: rows });
          })
          .catch(() => callback({ draw: d.draw, recordsTotal: 0, recordsFiltered: 0, data: [] }));
      },
      columns: [
        { data: null, render: (x, t, r, meta) => meta.row + meta.settings._iDisplayStart + 1 },
        { data: "UniqueSerialNo", defaultContent: "" },
        { data: "InternalID1", defaultContent: "" },
        { data: "DeviceID", defaultContent: "" },
        { data: "Status", defaultContent: "", render: (v) => badge(Number(v) === 1, "Active", "Inactive") },
      ],
    });

    return () => table.destroy();
  }, [viewBox]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = (v) => (v === undefined || v === null ? "-" : Number(v).toLocaleString("en-IN"));

  return (
    <div>
      <Helmet>
        <title>Tag Boxes | RFID Asset Management</title>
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
              <div className="row">
                <div className="col-12">
                  <div className="page-title-box d-sm-flex align-items-center justify-content-between">
                    <h4 className="mb-0 font-size-18">Tag Boxes</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">Tag Boxes</li>
                        <li className="breadcrumb-item active">Details</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- cards ---------- */}
              <div className="row">
                {[
                  ["Total Tag Boxes", summary?.totalTagBoxes, "bx-box"],
                  ["Assigned To Dept", summary?.assignedTagBoxes, "bx-buildings"],
                  ["Max Tags Per Box", summary?.tagBoxLimit, "bx-layer"],
                  ["Total RFID Tags", summary?.totalTagsCount, "bx-purchase-tag"],
                ].map(([label, value, icon]) => (
                  <div className="col-md-3 col-sm-6" key={label}>
                    <div className="card tbx-card">
                      <div className="tbx-stat">
                        <div>
                          <small>{label}</small>
                          <h4>{summary ? n(value) : "..."}</h4>
                        </div>
                        <i className={`bx ${icon}`} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* ---------- table ---------- */}
              <div className="card tbx-card">
                <div className="card-body">
                  <div className="tbx-filters">
                    <div>
                      <label htmlFor="tbx-stage">Show</label>
                      <select
                        id="tbx-stage"
                        className="form-select"
                        value={stage}
                        onChange={(e) => applyStage(e.target.value)}
                      >
                        {STAGE_FILTERS.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                    </div>
                    <button type="button" className="btn btn-light" onClick={refresh}>
                      <i className="bx bx-refresh me-1" /> Refresh
                    </button>
                    {/* Excel / PDF / Print buttons are placed here (common/tableExport.js) */}
                    <div className="rm-dt-export-host tbx-export-host" />
                  </div>

                  {loadError && <div className="tbx-error">{loadError}</div>}

                  <div className="table-responsive">
                    <table ref={tableRef} className="table table-bordered tbx-table w-100">
                      <thead>
                        <tr>
                          <th>Sl No</th>
                          <th>Tag Box ID</th>
                          <th>Tags Count</th>
                          <th>Tag Boxed Date</th>
                          <th>Current Stage</th>
                          <th>Department</th>
                          <th>Assigned Dept Date</th>
                          <th>Dept Status</th>
                          <th>Rice Mill</th>
                          <th>Assigned Rice Mill Date</th>
                          <th>Rice Mill Status</th>
                          <th>Buffer Godown</th>
                          <th>Assigned Godown Date</th>
                          <th>Godown Status</th>
                          <th>MLS Point</th>
                          <th>Assigned MLS Date</th>
                          <th>MLS Status</th>
                          <th>Fair Price Shop</th>
                          <th>Assigned FPS Date</th>
                          <th>FPS Status</th>
                          <th>Action</th>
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

      {viewBox && (
        <div className="tbx-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setViewBox(null)}>
          {/* "modal" class: the global Excel / PDF / Print buttons skip pop-up tables */}
          <div
            className="tbx-modal modal"
            style={{ display: "block", position: "relative", inset: "auto", height: "auto", overflow: "visible", zIndex: "auto" }}
          >
            <div className="tbx-modal-head">
              <h5 className="mb-0">Tags in box {viewBox}</h5>
              <button type="button" className="btn-close" aria-label="Close" onClick={() => setViewBox(null)} />
            </div>
            <div className="tbx-modal-body">
              <div className="tbx-counts">
                <div><small>Total</small><b>{viewCounts ? n(viewCounts.total) : "..."}</b></div>
                <div><small>Active</small><b>{viewCounts ? n(viewCounts.active) : "..."}</b></div>
                <div><small>Inactive</small><b>{viewCounts ? n(viewCounts.inactive) : "..."}</b></div>
              </div>
              <table ref={viewTableRef} className="table table-bordered tbx-table w-100">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Unique Serial No</th>
                    <th>RFID</th>
                    <th>Device ID</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody></tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default TagBoxes;
