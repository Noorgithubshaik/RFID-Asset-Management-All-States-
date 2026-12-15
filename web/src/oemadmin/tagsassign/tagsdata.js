import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import $ from "jquery";
import Helmet from "react-helmet";
import qrcode from "qrcode-generator";

import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";

import "../../assets/css/admin-page-theme.css";
import "../../assets/css/bootstrap.min.css";
import "../../assets/css/icons.min.css";
import "../../assets/css/app.min.css";

import SideMenu from "../../includes/oemadmin/sidemenu";
import TopMenu from "../../includes/oemadmin/topbar.js";
import { can } from "../../common/permissions.js";
import { loadPartyNames, renderParty as renderPartyCell } from "../../common/partyNames.js";

// ==========================================
// TABLE COLUMNS
// ==========================================

const COLUMNS = [
  ["SLNo", "SL No"],
  ["DeptID", "Department"],
  ["RiceMillID", "Rice Mill"],
  ["FCIID", "Buffer Godown"],
  ["MSID", "MLS Point"],
  ["RationShopID", "Fair Price Shop"],
  ["UniqueSerialNo", "Unique Serial No/QR Code"],
  ["InternalID1", "Internal ID"],
  ["CreatedDate", "Created Date"],
  // who added the tag (tagsdata.TagAddedBy, sent by the app when the tag is saved)
  ["TagAddedBy", "Tag Added By"],
  ["DateAssigned", "Date Assigned"],
  ["DateAssignedDEPT", "Date Assigned Dept"],
  ["DateAssignedRM", "Date Assigned RM"],
  ["DateAssignedFCI", "Date Assigned FCI"],
  ["DateAssignedMLS", "Date Assigned MLS"],
  ["DateAssignedRS", "Date Assigned RS"],
  ["Status", "Status"],
  ["DeptAssignedStatus", "Dept Assigned Status"],
  ["RMAssignedStatus", "RM Assigned Status"],
  ["FCIAssignedStatus", "FCI Assigned Status"],
  ["MLSAssignedStatus", "MLS Assigned Status"],
  ["RSAssignedStatus", "RS Assigned Status"],
  // last push of this tag to APSCSCL (tagsdata.push_status / push_date / push_message)
  ["push_status", "TCS Push"],
];

const DATE_COLUMNS = [
  "CreatedDate",
  "DateAssigned",
  "DateAssignedDEPT",
  "DateAssignedRM",
  "DateAssignedFCI",
  "DateAssignedMLS",
  "DateAssignedRS",
];

const QR_COLUMN_INDEX = 6;
const SLNO_COLUMN_INDEX = 0;

// ==========================================
// HEADER / BODY COLUMN ALIGNMENT
// ==========================================

// With scrollX, DataTables draws the header and the body as two separate
// tables. Their column widths are measured once at init; if the layout
// changes afterwards (modal still opening, sidebar toggle, window resize,
// zoom, page change) the header no longer lines up with the rows.
// This re-measures on every redraw and resize, plus twice after init once
// the layout has settled. Returns a cleanup function.
let alignSeq = 0;

const keepColumnsAligned = (table) => {
  // unique namespace so the main table and the modal table don't remove
  // each other's handlers
  const ns = `.rmAlign${++alignSeq}`;

  const adjust = () => {
    try {
      table.columns.adjust();
    } catch (e) {
      // table already destroyed
    }
  };

  table.on(`draw${ns}`, adjust);
  $(window).on(`resize${ns}`, adjust);
  $(document).on(`click${ns}`, "#vertical-menu-btn", () => setTimeout(adjust, 250));

  const t1 = setTimeout(adjust, 60);
  const t2 = setTimeout(adjust, 350);

  return () => {
    clearTimeout(t1);
    clearTimeout(t2);
    $(window).off(ns);
    $(document).off(ns);
    try {
      table.off(`draw${ns}`);
    } catch (e) {
      // table already destroyed
    }
  };
};

// ==========================================
// MODAL PORTAL
// ==========================================

// Renders a modal directly under <body>, so it always covers the visible
// screen no matter how far the page is scrolled (inside the page layout,
// a parent's transform/animation made `position: fixed` scroll with the
// content). The wrapper keeps the page's scoped `.tags-data-page` styles,
// and the page behind is locked from scrolling while a modal is open.
function ModalPortal({ children }) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return createPortal(<div className="tags-data-page">{children}</div>, document.body);
}

// ==========================================
// HTML ESCAPE
// ==========================================

const escapeHTML = (value) => {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

// ==========================================
// PCC CODE -> NAME (Department ... Fair Price Shop columns)
// ==========================================

// The tag rows only carry the code; names come from common/partyNames.js.
// A code that is not in the list is shown on its own.
const PARTY_KEYS = ["DeptID", "RiceMillID", "FCIID", "MSID", "RationShopID"];
const PARTY_TYPE = { DeptID: "dept", RiceMillID: "ricemill", FCIID: "godown", MSID: "mls", RationShopID: "fps" };
const renderParty = (key, code) => renderPartyCell(PARTY_TYPE[key], code);

// ==========================================
// DATE FORMAT
// ==========================================

// CreatedDate and DateAssigned* are treated as plain "clock" values: the
// numbers in the string are used exactly as stored, with NO timezone
// conversion. This is what stops the +5:30 shift. The API now sends
// "YYYY-MM-DD HH:mm:ss"; old ISO strings ("...T10:14:41.000Z") also work.
const CLOCK_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;

const pad2 = (n) => String(n).padStart(2, "0");

// Sortable key "YYYY-MM-DD HH:mm:ss", or "" when the value is not a date
const clockKey = (value) => {
  if (!value) return "";

  const m = CLOCK_RE.exec(String(value));

  if (m) return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}`;

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return "";

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(
    d.getDate(),
  )} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
};

// Display format, e.g. "16/11/2026, 10:14:41 am"
const dateValue = (value) => {
  if (!value) return "";

  const key = clockKey(value);

  if (!key) return String(value);

  const [datePart, timePart] = key.split(" ");
  const [y, mo, d] = datePart.split("-");
  const [h, mi, s] = timePart.split(":");

  const hour = Number(h);
  const h12 = hour % 12 || 12;
  const ampm = hour >= 12 ? "pm" : "am";

  return `${d}/${mo}/${y}, ${h12}:${mi}:${s} ${ampm}`;
};

// Calendar day (YYYY-MM-DD) of a date value
const dayKey = (value) => {
  const key = clockKey(value);

  return key ? key.slice(0, 10) : null;
};

// ==========================================
// QR CODE GENERATOR
// ==========================================

const renderQRCode = (value) => {
  if (!value) return "";

  try {
    const serial = String(value);

    const qr = qrcode(0, "M");

    qr.addData(serial);
    qr.make();

    const qrImage = qr.createDataURL(4, 2);

    return `
            <div class="tag-qr-container">
                <img
                    src="${qrImage}"
                    alt="QR Code"
                    class="tag-qr-image"
                />

                <div class="tag-qr-serial">
                    ${escapeHTML(serial)}
                </div>
            </div>
        `;
  } catch (error) {
    console.error("QR generation error:", error);
    return escapeHTML(value);
  }
};

// ==========================================
// STATUS BADGE
// ==========================================

// TCS push: "Pushed" / "Failed" badge, with the date and APSCSCL's message on hover
const renderPush = (value, row) => {
  if (value === null || value === undefined || value === "") return "";
  const ok = String(value) === "1";
  const tip = [row?.push_date ? String(row.push_date) : "", row?.push_message || ""].filter(Boolean).join(" — ");
  const style = ok
    ? "color:#067647;background:rgba(18,183,106,.12)"
    : "color:#b42318;background:rgba(240,68,56,.12)";
  return `<span title="${escapeHTML(tip)}" style="display:inline-block;padding:3px 9px;border-radius:12px;font-size:12px;font-weight:600;${style}">${ok ? "Pushed" : "Failed"}</span>`;
};

const renderStatus = (value) => {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const active = ["1", "true", "yes", "assigned", "active"].includes(
    String(value).toLowerCase(),
  );

  const label = active ? "Assigned / Active" : String(value);

  const color = active ? "#198754" : "#6c757d";

  const background = active ? "rgba(25,135,84,.12)" : "rgba(108,117,125,.12)";

  return `
        <span style="
            display:inline-block;
            padding:4px 9px;
            border-radius:20px;
            background:${background};
            color:${color};
            font-size:11px;
            font-weight:700;
            white-space:nowrap;
        ">
            ${escapeHTML(label)}
        </span>
    `;
};

// ==========================================
// LATEST TAG (by CreatedDate)
// ==========================================

// Recent tags are counted TIME-wise, not day-wise. Tags whose time is within
// this many minutes of the newest time in that column form one "batch".
const BATCH_WINDOW_MINUTES = 5;

// "YYYY-MM-DD HH:mm:ss" -> milliseconds (pure clock maths, no timezone)
const keyToMs = (key) => {
  const m = CLOCK_RE.exec(key);

  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : NaN;
};

const msToKey = (ms) =>
  new Date(ms).toISOString().slice(0, 19).replace("T", " ");

// Newest batch for one date column (CreatedDate or DateAssigned)
const latestBatch = (records, field) => {
  let latestKey = "";

  records.forEach((r) => {
    const k = clockKey(r[field]);

    if (k > latestKey) latestKey = k;
  });

  if (!latestKey) return null;

  const to = latestKey;
  const from = msToKey(keyToMs(latestKey) - BATCH_WINDOW_MINUTES * 60 * 1000);

  let count = 0;

  records.forEach((r) => {
    const k = clockKey(r[field]);

    if (k && k >= from && k <= to) count++;
  });

  return { field, count, from, to };
};

// main  = the newest batch overall (by time)
// other = the newest batch of the other kind (shown as a second line)
const summarizeRecent = (records) => {
  if (!Array.isArray(records) || records.length === 0) return null;

  const added = latestBatch(records, "CreatedDate");
  const assigned = latestBatch(records, "DateAssigned");

  if (!added && !assigned) return null;

  const main = !assigned || (added && added.to >= assigned.to) ? added : assigned;
  const other = main === added ? assigned : added;

  return { main, other };
};

const batchKind = (batch) => (batch.field === "CreatedDate" ? "added" : "assigned");

// ==========================================
// MISSING SERIAL NUMBERS
// ==========================================

// Serials look like "APRFID-00000001": a prefix followed by a zero-padded
// running number that goes up by 1. This finds every number between 1 and
// the highest serial that has no tag record, and groups them into ranges.
const SERIAL_RE = /^(.*?)(\d+)$/;

const findMissingSerials = (records) => {
  if (!Array.isArray(records) || records.length === 0) return null;

  // use the most common prefix (e.g. "APRFID-") and its padding width
  const prefixCount = {};
  const parsed = [];

  records.forEach((r) => {
    const m = SERIAL_RE.exec(String(r.UniqueSerialNo || "").trim());
    if (!m) return;
    parsed.push(m);
    prefixCount[m[1]] = (prefixCount[m[1]] || 0) + 1;
  });

  if (parsed.length === 0) return null;

  const prefix = Object.keys(prefixCount).sort((a, b) => prefixCount[b] - prefixCount[a])[0];

  let width = 0;
  const present = new Set();

  parsed.forEach((m) => {
    if (m[1] !== prefix) return;
    present.add(Number(m[2]));
    width = Math.max(width, m[2].length);
  });

  let max = 0;
  present.forEach((n) => { if (n > max) max = n; });
  const label = (n) => `${prefix}${String(n).padStart(width, "0")}`;

  const ranges = [];
  let missingCount = 0;
  let start = null;

  for (let n = 1; n <= max + 1; n++) {
    const missing = n <= max && !present.has(n);
    if (missing) {
      missingCount++;
      if (start === null) start = n;
    } else if (start !== null) {
      ranges.push({ from: start, to: n - 1, count: n - start, fromLabel: label(start), toLabel: label(n - 1) });
      start = null;
    }
  }

  return {
    prefix,
    max,
    firstLabel: label(1),
    lastLabel: label(max),
    presentCount: present.size,
    missingCount,
    ranges,
    label,
  };
};

// ==========================================
// MAIN COMPONENT
// ==========================================

function TagsData() {
  const API_HOST = localStorage.getItem("API_HOST");
  const API_PORT = localStorage.getItem("API_PORT");

  const API_URL = `http://${API_HOST}:${API_PORT}/tagsDatasRoutes/getPaginatedTagsDatasMapped`;

  const SUMMARY_URL = `http://${API_HOST}:${API_PORT}/tagsDatasRoutes/getTagBoxSummary`;

  const tableRef = useRef(null);
  const dtRef = useRef(null);
  const alignCleanupRef = useRef(null);

  const releaseAlign = () => {
    if (alignCleanupRef.current) {
      alignCleanupRef.current();
      alignCleanupRef.current = null;
    }
  };

  // "newest" (default, last scanned first) | "oldest" | "other" (a column header was clicked)
  const sortModeRef = useRef("newest");

  const [totalTags, setTotalTags] = useState("—");
  const [summaryError, setSummaryError] = useState(false);

  const [sortMode, setSortMode] = useState("newest");

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  // Latest RFID batch and modal data
  const [recent, setRecent] = useState(null);
  const [allTags, setAllTags] = useState([]);
  const [recentModalOpen, setRecentModalOpen] = useState(false);

  const recentModalTableRef = useRef(null);
  const recentModalDtRef = useRef(null);

  // ==========================================
  // LOAD TOTAL TAGS COUNT
  // ==========================================

  const loadSummary = useCallback(async () => {
    try {
      const response = await axios.get(SUMMARY_URL);

      const data = response.data?.data ?? response.data ?? {};

      setTotalTags(data.totalTagsCount ?? data.totalTags ?? "—");

      setSummaryError(false);
    } catch (error) {
      console.error("Summary error:", error);
      setSummaryError(true);
    }
  }, [SUMMARY_URL]);

  // ==========================================
  // FETCH ALL TAG RECORDS
  // QR CODE ASCENDING
  // ==========================================

  // One request for `length` rows starting at `start`.
  // `silent` requests don't show the full-page loader (background loading).
  const fetchTagBatch = useCallback(async (start, length, draw, silent) => {
    const payload = {
      draw,
      start,
      length,
      search: { value: "", regex: false },
      order: [{ column: QR_COLUMN_INDEX, dir: "asc" }],
      columns: COLUMNS.map(([key]) => ({
        data: key,
        name: key,
        searchable: true,
        orderable: key !== "SLNo",
        search: { value: "", regex: false },
      })),
    };

    const response = await axios.post(API_URL, payload, {
      headers: { "Content-Type": "application/json" },
      silentProgress: silent,
    });

    const json = response.data;

    if (json?.success === false) {
      throw new Error(json.message || "Unable to fetch tag records");
    }

    const rows = Array.isArray(json?.data) ? json.data : [];
    const count = json?.recordsTotal ?? json?.recordsFiltered ?? json?.totalRecords;
    const total = count !== undefined && count !== null ? Number(count) : null;

    return { rows, total };
  }, [API_URL]);

  // Loads a small first page quickly and hands it to `onFirstPage`, so the
  // table can be shown at once. The rest is then fetched in the background,
  // several batches at a time, and the full list is returned.
  // Used only for the "recently added" and "missing serial" cards, which need
  // every record. The table itself pages on the server and never waits for
  // this. `isCancelled()` stops the download when the page is left or
  // refreshed. Batches are fetched a few at a time and the browser gets a
  // breather between them, so the page stays responsive.
  const fetchAllTags = useCallback(async (isCancelled) => {
    const batchSize = 2000;
    const parallel = 2;

    const first = await fetchTagBatch(0, batchSize, 1, true);
    if (isCancelled()) return null;

    // total unknown: fall back to fetching one batch after another
    if (first.total === null) {
      let all = first.rows;
      let start = all.length;
      let draw = 2;
      if (first.rows.length < batchSize) return all;
      while (!isCancelled()) {
        const { rows } = await fetchTagBatch(start, batchSize, draw++, true);
        if (rows.length === 0) break;
        all = all.concat(rows);
        start += rows.length;
        if (rows.length < batchSize) break;
      }
      return isCancelled() ? null : all;
    }

    const starts = [];
    for (let s = first.rows.length; s < first.total; s += batchSize) starts.push(s);

    const results = new Array(starts.length);
    let next = 0;
    const worker = async () => {
      while (next < starts.length && !isCancelled()) {
        const i = next++;
        const { rows } = await fetchTagBatch(starts[i], batchSize, i + 2, true);
        results[i] = rows;
        await new Promise((r) => setTimeout(r, 0));
      }
    };
    await Promise.all(Array.from({ length: Math.min(parallel, starts.length) }, worker));

    if (isCancelled()) return null;
    const all = [];
    [first.rows, ...results].forEach((rows) => {
      for (let i = 0; i < rows.length; i++) all.push(rows[i]);
    });
    return all;
  }, [fetchTagBatch]);



  // ==========================================
  // INITIALIZE FRONTEND DATATABLE
  // ==========================================

  const initializeTable = useCallback(() => {
    if (!tableRef.current) return;

    releaseAlign();

    if ($.fn.DataTable.isDataTable(tableRef.current)) {
      $(tableRef.current).DataTable().destroy();
    }

    $.fn.dataTable.ext.errMode = "console";

    const table = $(tableRef.current).DataTable({
      // paging, search and sorting run on the server, so only the rows on
      // screen are ever downloaded or drawn
      serverSide: true,

      processing: true,

      searchDelay: 500,

      ajax: function (d, callback) {
        axios
          .post(API_URL, d, { headers: { "Content-Type": "application/json" } })
          .then((response) => {
            const json = response.data || {};

            if (json.success === false) {
              throw new Error(json.message || "Unable to fetch tag records");
            }

            const total = Number(json.recordsTotal ?? json.totalRecords ?? 0);

            setLoadError("");

            callback({
              draw: json.draw ?? d.draw,
              recordsTotal: total,
              recordsFiltered: Number(json.recordsFiltered ?? total),
              data: Array.isArray(json.data) ? json.data : [],
            });
          })
          .catch((error) => {
            console.error("Unable to load tags:", error);
            setLoadError(
              error.response?.data?.message || error.message || "Unable to load tag records",
            );
            callback({ draw: d.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
          });
      },

      paging: true,

      searching: true,

      ordering: true,

      responsive: false,

      scrollX: false,

      autoWidth: true,

      deferRender: true,

      pageLength: 10,

      lengthMenu: [
        [10, 25, 50, 100],
        [10, 25, 50, 100],
      ],

      language: {
        search: "Search tags:",

        searchPlaceholder: "Search serial number, EPC, ID...",

        emptyTable: "No tag records found",

        zeroRecords: "No matching tag records found",

        processing: "Loading tag records...",
      },

      // ==========================================
      // COLUMN DEFINITIONS
      // ==========================================

      columns: COLUMNS.map(([key]) => ({
        data: key,

        defaultContent: "",

        className: PARTY_KEYS.includes(key) ? "td-party" : "",

        // SL NO IS A DISPLAY ROW NUMBER.
        // It is not the original database SLNo.
        render: function (value, type, row, meta) {
          if (key === "SLNo") {
            const rowNumber = meta.row + meta.settings._iDisplayStart + 1;

            return rowNumber;
          }

          if (value === null || value === undefined || value === "") {
            return "";
          }

          // QR CODE COLUMN
          if (key === "UniqueSerialNo") {
            if (type === "display") {
              return renderQRCode(value);
            }

            return String(value);
          }

          // DATE COLUMNS (CreatedDate, DateAssigned*)
          if (DATE_COLUMNS.includes(key)) {
            // shown in the table
            if (type === "display") {
              return escapeHTML(dateValue(value));
            }

            // search: matches 16/11/2026, 10:14 am and 2026-11-16
            if (type === "filter") {
              return `${dateValue(value)} ${clockKey(value)}`;
            }

            // sort: chronological order
            return clockKey(value);
          }

          // SORTING AND SEARCHING
          if (type !== "display") {
            return value;
          }

          // PCC CODE - NAME
          if (PARTY_KEYS.includes(key)) {
            return renderParty(key, value);
          }

          if (key === "push_status") {
            return renderPush(value, row);
          }

          // STATUS COLUMNS
          if (key === "Status" || key.endsWith("AssignedStatus")) {
            return renderStatus(value);
          }

          return escapeHTML(value);
        },
      })),

      // ==========================================
      // SL NO NOT SORTABLE
      // NEWEST FIRST BY DEFAULT
      // ==========================================

      columnDefs: [
        {
          targets: SLNO_COLUMN_INDEX,
          orderable: false,
          searchable: false,
        },
      ],

      // Last in, first out: the server sorts on the database SLNo (it goes up
      // by one for every tag saved), so the latest scanned tags come first.
      // The column header itself stays unclickable (it shows the row number);
      // the Newest / Oldest button switches the direction.
      order: [[SLNO_COLUMN_INDEX, "desc"]],

      // ==========================================
      // DRAW CALLBACK
      // ==========================================

      drawCallback: function () {
        const info = this.api().page.info();

        // while only the first rows are loaded, keep the real total from the summary
        if (info && info.recordsTotal) {
          setTotalTags(info.recordsTotal);
        }
      },
    });

    dtRef.current = table;
    alignCleanupRef.current = keepColumnsAligned(table);

    // ==========================================
    // HEADER SORT EVENT
    // ==========================================

    // keeps the Newest / Oldest button in step with the table's sort
    table.on("order.dt", function () {
      const current = table.order()[0];
      const mode =
        current && current[0] === SLNO_COLUMN_INDEX
          ? current[1] === "desc" ? "newest" : "oldest"
          : "other"; // sorted by clicking another column header

      sortModeRef.current = mode;
      setSortMode(mode);
    });
  }, [API_URL]);

  // ==========================================
  // BACKGROUND LOAD FOR THE SUMMARY CARDS
  // ==========================================

  // The table pages on the server. The "recently added" and "missing serial"
  // cards need every record, so they are filled from a background download
  // that never touches the table. A newer run (Refresh) cancels the older one.
  const runIdRef = useRef(0);

  const loadCardsData = useCallback(async () => {
    const runId = ++runIdRef.current;
    const isCancelled = () => runIdRef.current !== runId;

    setLoading(true);

    try {
      const records = await fetchAllTags(isCancelled);

      if (!records || isCancelled()) return;

      setAllTags(records);
      setRecent(summarizeRecent(records));
    } catch (error) {
      if (!isCancelled()) console.error("Unable to load card data:", error);
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  }, [fetchAllTags]);

  // ==========================================
  // INITIAL LOAD
  // ==========================================

  useEffect(() => {
    loadSummary();
    initializeTable();
    loadCardsData();

    return () => {
      runIdRef.current++; // cancels the background download

      if (dtRef.current) {
        releaseAlign();
        dtRef.current.off("order.dt");

        dtRef.current.destroy();

        dtRef.current = null;
      }
    };
  }, [loadSummary, initializeTable, loadCardsData]);

  // names for the Department ... Fair Price Shop columns; once loaded, the
  // rows on screen are drawn again (no new request) with "code - name"
  useEffect(() => {
    let alive = true;
    loadPartyNames(`http://${API_HOST}:${API_PORT}`).then(() => {
      if (!alive) return;
      [dtRef.current, recentModalDtRef.current].forEach((t) => {
        try {
          if (t) {
            t.rows().invalidate("data");
            t.columns.adjust();
          }
        } catch (e) {
          // table already destroyed
        }
      });
    });
    return () => {
      alive = false;
    };
  }, [API_HOST, API_PORT]);

  // ==========================================
  // REFRESH
  // ==========================================

  // Reloads the current page in place (page, sort and search are kept)
  // instead of rebuilding the whole table.
  const refresh = () => {
    setRecentModalOpen(false);
    setLoadError("");

    loadSummary();

    if (dtRef.current) {
      dtRef.current.ajax.reload(null, false);
    }

    loadCardsData();
  };

  // ==========================================
  // RECENT TAGS MODAL
  // ==========================================

  const recentTags = useMemo(() => {
    if (!recent?.main || !Array.isArray(allTags)) return [];

    return allTags.filter((row) => {
      const key = clockKey(row[recent.main.field]);
      return !!key && key >= recent.main.from && key <= recent.main.to;
    });
  }, [allTags, recent]);

  const handleLatestTagClick = () => {
    if (!recent || recentTags.length === 0) return;
    setRecentModalOpen(true);
  };

  // Build a separate DataTable inside the recent-tags modal.
  useEffect(() => {
    if (!recentModalOpen || !recentModalTableRef.current) return undefined;

    const tableElement = recentModalTableRef.current;

    if ($.fn.DataTable.isDataTable(tableElement)) {
      $(tableElement).DataTable().destroy();
    }

    // column of the date that defines the batch (CreatedDate or DateAssigned)
    const recentSortIndex = COLUMNS.findIndex(([k]) => k === recent?.main?.field);

    const table = $(tableElement).DataTable({
      data: recentTags,
      processing: false,
      serverSide: false,
      paging: true,
      searching: true,
      ordering: true,
      responsive: false,
      scrollX: false,
      autoWidth: true,
      deferRender: true,
      pageLength: 10,
      lengthMenu: [[10, 25, 50, 100], [10, 25, 50, 100]],
      language: {
        search: "Search tags:",
        searchPlaceholder: "Search QR code, RFID, ID...",
        emptyTable: "No recently added RFID tags found",
        zeroRecords: "No matching RFID tags found",
      },
      columns: COLUMNS.map(([key]) => ({
        data: key,
        defaultContent: "",
        render: function (value, type, row, meta) {
          if (key === "SLNo") {
            return meta.row + meta.settings._iDisplayStart + 1;
          }

          if (value === null || value === undefined || value === "") {
            return "";
          }

          if (key === "UniqueSerialNo") {
            return type === "display" ? renderQRCode(value) : String(value);
          }

          if (DATE_COLUMNS.includes(key)) {
            if (type === "display") return escapeHTML(dateValue(value));
            if (type === "filter") return `${dateValue(value)} ${clockKey(value)}`;
            return clockKey(value);
          }

          if (key === "Status" || key.endsWith("AssignedStatus")) {
            return type === "display" ? renderStatus(value) : value;
          }

          if (key === "push_status") {
            return type === "display" ? renderPush(value, row) : value;
          }

          if (PARTY_KEYS.includes(key)) {
            return type === "display" ? renderParty(key, value) : value;
          }

          return type === "display" ? escapeHTML(value) : value;
        },
      })),
      columnDefs: [{
        targets: SLNO_COLUMN_INDEX,
        orderable: false,
        searchable: false,
      }],
      // newest first, on the date the batch was found by (Created Date or Date Assigned)
      order: [[recentSortIndex > 0 ? recentSortIndex : QR_COLUMN_INDEX, "desc"]],
    });

    recentModalDtRef.current = table;
    const releaseModalAlign = keepColumnsAligned(table);

    return () => {
      releaseModalAlign();
      if ($.fn.DataTable.isDataTable(tableElement)) {
        table.destroy();
      }
      recentModalDtRef.current = null;
    };
  }, [recentModalOpen, recentTags, recent]);

  const closeRecentModal = () => {
    setRecentModalOpen(false);
  };

  // ==========================================
  // MISSING SERIAL NUMBERS MODAL
  // ==========================================

  const missing = useMemo(() => findMissingSerials(allTags), [allTags]);
  const [missingModalOpen, setMissingModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // every missing serial, one per line (for copy / download)
  const missingListText = () => {
    if (!missing) return "";
    const lines = [];
    missing.ranges.forEach((r) => {
      for (let n = r.from; n <= r.to; n++) lines.push(missing.label(n));
    });
    return lines.join("\n");
  };

  const copyMissing = async () => {
    try {
      await navigator.clipboard.writeText(missingListText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      console.error("Copy failed:", e);
    }
  };

  const downloadMissing = () => {
    const csv = "Missing Serial No\n" + missingListText();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `missing-serial-numbers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ==========================================
  // NEWEST FIRST / OLDEST FIRST
  // ==========================================

  // newest -> oldest; oldest or any column sort -> back to newest first
  const toggleSort = () => {
    const next = sortModeRef.current === "newest" ? "oldest" : "newest";

    sortModeRef.current = next;

    setSortMode(next);

    if (dtRef.current) {
      dtRef.current.order([[SLNO_COLUMN_INDEX, next === "newest" ? "desc" : "asc"]]).draw();
    }
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <div id="layout-wrapper" className="tags-data-page">
      <Helmet>
        <title>Tags Data</title>
      </Helmet>

      {/* TOP MENU */}
      <header id="page-topbar">
        <TopMenu />
      </header>

      {/* SIDE MENU */}
      <SideMenu />

      {/* MAIN CONTENT */}
      <div className="main-content">
        <div className="page-content">
          <div className="container-fluid">
            {/* PAGE HEADER */}
            <div className="row align-items-center mb-3">
              <div className="col-md-7">
                <h4 className="mb-1">Tags Data</h4>

                <p className="text-muted mb-0">
                  Complete RFID tag master records and assignment status
                </p>
              </div>

              <div className="col-md-5 text-md-end mt-3 mt-md-0">
                {/* SORT BUTTON */}
                <button
                  type="button"
                  className="btn btn-outline-primary me-2"
                  onClick={toggleSort}
                  disabled={!dtRef.current}
                >
                  <i
                    className={`bx ${
                      sortMode === "newest" ? "bx-sort-down" : sortMode === "oldest" ? "bx-sort-up" : "bx-sort"
                    } me-1`}
                  />

                  {sortMode === "newest"
                    ? "Newest first"
                    : sortMode === "oldest"
                      ? "Oldest first"
                      : "Show newest first"}
                </button>

                {/* REFRESH BUTTON */}
                <button
                  type="button"
                  className="btn btn-outline-primary"
                  onClick={refresh}
                >
                  <i className="bx bx-refresh me-1" />

                  Refresh Data
                </button>
              </div>
            </div>

            {/* LOADING MESSAGE */}
            {/* the table is already usable; only the two cards below are still filling in */}
            {loading && (
              <div className="alert alert-info py-2">
                <i className="bx bx-loader-alt bx-spin me-2" />
                Loading the recent-tags and missing-serial details in the background. The table is ready to use.
              </div>
            )}

            {/* ERROR MESSAGE */}
            {loadError && (
              <div className="alert alert-danger">
                {loadError}

                <button
                  className="btn btn-sm btn-outline-danger ms-3"
                  onClick={refresh}
                >
                  Retry
                </button>
              </div>
            )}

            {/* DASHBOARD CARDS */}

            <div className="row mb-3">
              {/* TOTAL TAGS CARD */}

              <div className="col-xl-3 col-md-5 col-sm-7 mb-3">
                <div className="card border-0 shadow-sm tags-total-card h-100">
                  <div className="card-body d-flex align-items-center justify-content-between">
                    <div>
                      <div
                        className="text-muted text-uppercase fw-semibold"
                        style={{
                          fontSize: "11px",
                          letterSpacing: ".08em",
                        }}
                      >
                        Total Tags
                      </div>

                      <div
                        className="mt-2 fw-bold"
                        style={{
                          fontSize: "30px",
                          lineHeight: 1.1,
                        }}
                      >
                        {totalTags === "—"
                          ? "—"
                          : Number(totalTags).toLocaleString("en-IN")}
                      </div>

                      {summaryError && (
                        <small className="text-warning">
                          Summary unavailable
                        </small>
                      )}
                    </div>

                    <div className="tags-total-icon">
                      <i className="bx bx-purchase-tag" />
                    </div>
                  </div>
                </div>
              </div>

              {/* RECENTLY ADDED RFID TAG CARD */}

              <div className="col-xl-4 col-md-7 col-sm-12 mb-3">
                <button
                  type="button"
                  className="card border-0 shadow-sm tags-latest-card w-100 h-100 text-start"
                  onClick={handleLatestTagClick}
                  disabled={loading || !recent}
                  title="Click to view the recently added RFID tags"
                >
                  <div className="card-body d-flex align-items-center justify-content-between">
                    <div style={{ minWidth: 0 }}>
                      <div
                        className="text-muted text-uppercase fw-semibold"
                        style={{
                          fontSize: "11px",
                          letterSpacing: ".08em",
                        }}
                      >
                        Recently Added RFID Tags
                      </div>

                      <div className="mt-2 fw-bold latest-tag-serial">
                        {recent
                          ? `${recent.main.count.toLocaleString("en-IN")} ${
                              recent.main.count === 1 ? "tag" : "tags"
                            } ${batchKind(recent.main)}`
                          : "No tags found"}
                      </div>

                      <div className="mt-2 latest-tag-date">
                        <i className="bx bx-calendar me-1" />

                        {recent
                          ? dateValue(recent.main.to)
                          : "Date unavailable"}
                      </div>

                      {recent?.other && (
                        <div className="mt-1 latest-tag-date">
                          Last {batchKind(recent.other)}:{" "}
                          {recent.other.count.toLocaleString("en-IN")} ·{" "}
                          {dateValue(recent.other.to)}
                        </div>
                      )}

                      <small className="latest-tag-hint">
                        Click to view these tags in the modal
                      </small>
                    </div>

                    <div className="tags-latest-icon">
                      <i className="bx bx-time-five" />
                    </div>
                  </div>
                </button>
              </div>

              {/* MISSING SERIAL NUMBERS CARD */}

              <div className="col-xl-4 col-md-7 col-sm-12 mb-3">
                <button
                  type="button"
                  className={`card border-0 shadow-sm tags-latest-card tags-missing-card w-100 h-100 text-start${
                    missing && missing.missingCount === 0 ? " is-ok" : ""
                  }`}
                  onClick={() => setMissingModalOpen(true)}
                  disabled={loading || !missing || missing.missingCount === 0}
                  title="Click to view the missing serial numbers"
                >
                  <div className="card-body d-flex align-items-center justify-content-between">
                    <div style={{ minWidth: 0 }}>
                      <div
                        className="text-muted text-uppercase fw-semibold"
                        style={{ fontSize: "11px", letterSpacing: ".08em" }}
                      >
                        Missing Serial Nos
                      </div>

                      <div className="mt-2 fw-bold missing-count">
                        {loading
                          ? "Checking…"
                          : !missing
                            ? "No serials found"
                            : missing.missingCount === 0
                              ? "None – sequence complete"
                              : `${missing.missingCount.toLocaleString("en-IN")} missing`}
                      </div>

                      {missing && (
                        <div className="mt-2 latest-tag-date">
                          <i className="bx bx-list-ol me-1" />
                          {missing.firstLabel} – {missing.lastLabel}
                        </div>
                      )}

                      {missing && (
                        <div className="mt-1 latest-tag-date">
                          {missing.presentCount.toLocaleString("en-IN")} present
                          {missing.missingCount > 0 &&
                            ` · ${missing.ranges.length.toLocaleString("en-IN")} ${
                              missing.ranges.length === 1 ? "gap" : "gaps"
                            }`}
                        </div>
                      )}

                      {missing && missing.missingCount > 0 && (
                        <small className="latest-tag-hint">
                          Click to view the missing numbers
                        </small>
                      )}
                    </div>

                    <div className="tags-missing-icon">
                      <i
                        className={
                          missing && missing.missingCount === 0
                            ? "bx bx-check-shield"
                            : "bx bx-error-circle"
                        }
                      />
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* TAG MASTER TABLE */}
            <div className="card border-0 shadow-sm">
              <div className="card-body">
                <div className="d-flex flex-wrap align-items-center justify-content-between mb-3">
                  <div>
                    <h5 className="card-title mb-1">Tag Master Records</h5>

                    <small className="text-muted">
                      Search, sort and browse the complete tag register
                    </small>
                  </div>

                  <span className="badge bg-primary-subtle text-primary">
                    {COLUMNS.length} fields
                  </span>
                </div>

                {/* DATATABLE */}
                <div className="tags-data-table-wrap">
                  <table
                    ref={tableRef}
                    className="table table-bordered table-hover nowrap tags-data-table"
                  >
                    <thead>
                      <tr>
                        {COLUMNS.map(([, label]) => (
                          <th key={label}>{label}</th>
                        ))}
                      </tr>
                    </thead>

                    <tbody />
                  </table>
                </div>
              </div>
            </div>

            {/* ==========================================
                RECENTLY ADDED RFID TAGS MODAL
            ========================================== */}
            {missingModalOpen && missing && (
              <ModalPortal>
              <div
                className="recent-tags-modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="missingSerialsTitle"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) setMissingModalOpen(false);
                }}
              >
                <div className="recent-tags-modal-dialog missing-modal-dialog">
                  <div className="recent-tags-modal-content">
                    <div className="modal-header recent-tags-modal-header">
                      <div>
                        <h5 className="modal-title fw-bold" id="missingSerialsTitle">
                          <i className="bx bx-error-circle me-2 text-danger" />
                          Missing Serial Numbers
                        </h5>
                        <small className="text-muted">
                          Numbers between {missing.firstLabel} and {missing.lastLabel} with no tag record
                        </small>
                      </div>
                      <button
                        type="button"
                        className="btn-close"
                        aria-label="Close"
                        onClick={() => setMissingModalOpen(false)}
                      />
                    </div>

                    <div className="modal-body">
                      <div className="row g-3 mb-3">
                        <div className="col-sm-4">
                          <div className="recent-modal-summary h-100">
                            <small className="text-muted">EXPECTED</small>
                            <h3 className="fw-bold mt-2 mb-0">{missing.max.toLocaleString("en-IN")}</h3>
                          </div>
                        </div>
                        <div className="col-sm-4">
                          <div className="recent-modal-summary h-100">
                            <small className="text-muted">PRESENT</small>
                            <h3 className="fw-bold mt-2 mb-0 text-success">
                              {missing.presentCount.toLocaleString("en-IN")}
                            </h3>
                          </div>
                        </div>
                        <div className="col-sm-4">
                          <div className="recent-modal-summary h-100">
                            <small className="text-muted">MISSING</small>
                            <h3 className="fw-bold mt-2 mb-0 text-danger">
                              {missing.missingCount.toLocaleString("en-IN")}
                            </h3>
                          </div>
                        </div>
                      </div>

                      <div className="missing-table-wrap">
                        <table className="table table-bordered table-hover mb-0 missing-table">
                          <thead>
                            <tr>
                              <th style={{ width: 60 }}>#</th>
                              <th>From</th>
                              <th>To</th>
                              <th className="text-end">Missing</th>
                            </tr>
                          </thead>
                          <tbody>
                            {missing.ranges.map((r, i) => (
                              <tr key={r.from}>
                                <td>{i + 1}</td>
                                <td className="fw-semibold">{r.fromLabel}</td>
                                <td className="fw-semibold">{r.count === 1 ? "—" : r.toLabel}</td>
                                <td className="text-end">
                                  <span className="missing-pill">{r.count.toLocaleString("en-IN")}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="modal-footer recent-tags-modal-footer">
                      <button type="button" className="btn btn-outline-primary" onClick={copyMissing}>
                        <i className={`bx ${copied ? "bx-check" : "bx-copy"} me-1`} />
                        {copied ? "Copied" : "Copy list"}
                      </button>
                      {can("TagsData", "export") && (
                        <button type="button" className="btn btn-primary" onClick={downloadMissing}>
                          <i className="bx bx-download me-1" />
                          Download CSV
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setMissingModalOpen(false)}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              </ModalPortal>
            )}

            {recentModalOpen && (
              <ModalPortal>
              <div
                className="recent-tags-modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="recentTagsModalTitle"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) closeRecentModal();
                }}
              >
                <div className="recent-tags-modal-dialog">
                  <div className="recent-tags-modal-content">
                    <div className="modal-header recent-tags-modal-header">
                      <div>
                        <h5 className="modal-title fw-bold" id="recentTagsModalTitle">
                          <i className="bx bx-purchase-tag me-2 text-primary" />
                          Recently Added RFID Tags
                        </h5>
                        <small className="text-muted">Latest RFID tag batch details</small>
                      </div>
                      <button
                        type="button"
                        className="btn-close"
                        aria-label="Close"
                        onClick={closeRecentModal}
                      />
                    </div>

                    <div className="modal-body">
                      <div className="row g-3 mb-4">
                        <div className="col-md-4">
                          <div className="recent-modal-summary h-100">
                            <small className="text-muted">RECENT BATCH COUNT</small>
                            <div className="d-flex align-items-center justify-content-between mt-2">
                              <div>
                                <h3 className="fw-bold mb-0">
                                  {recentTags.length.toLocaleString("en-IN")}
                                </h3>
                                <small className="text-muted">RFID Tags</small>
                              </div>
                              <i className="bx bx-purchase-tag text-primary" style={{ fontSize: "38px" }} />
                            </div>
                          </div>
                        </div>
                        <div className="col-md-5">
                          <div className="recent-modal-summary h-100">
                            <small className="text-muted">LATEST BATCH DATE &amp; TIME</small>
                            <h6 className="fw-bold mt-3 mb-1">{dateValue(recent?.main?.to)}</h6>
                            <small className="text-muted">
                              {recent?.main ? (batchKind(recent.main) === "added" ? "Recently Added" : "Recently Assigned") : "Date unavailable"}
                            </small>
                          </div>
                        </div>
                      </div>

                      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
                        <div>
                          <h6 className="fw-bold mb-1">Recent RFID Tag Records</h6>
                          <small className="text-muted">Search and browse the latest tag records</small>
                        </div>
                        <span className="badge bg-primary">
                          {recentTags.length.toLocaleString("en-IN")} Records
                        </span>
                      </div>

                      <div className="recent-modal-table-wrap">
                        <table
                          ref={recentModalTableRef}
                          className="table table-bordered table-hover nowrap recent-modal-table"
                        >
                          <thead>
                            <tr>
                              {COLUMNS.map(([, label]) => (
                                <th key={label}>{label}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody />
                        </table>
                      </div>
                    </div>

                    <div className="modal-footer recent-tags-modal-footer">
                      <button type="button" className="btn btn-secondary" onClick={closeRecentModal}>
                        <i className="bx bx-x me-1" /> Close
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              </ModalPortal>
            )}
          </div>
        </div>
      </div>

      <div className="rightbar-overlay" />

      {/* ==========================================
                PAGE STYLES
            ========================================== */}

      <style>{`
                .tags-data-page .tags-total-card {
                    border-radius: 13px;
                    background: var(--bs-card-bg, #fff);
                }

                .tags-data-page .tags-total-icon {
                    width: 52px;
                    height: 52px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 14px;
                    background: rgba(49,87,164,.11);
                    color: #3157a4;
                    font-size: 27px;
                }

                /* TABLE HEADER */
                .tags-data-page .tags-data-table thead th {
                    background: #203b70 !important;
                    color: #fff !important;
                    font-size: 12px;
                    font-weight: 700;
                    white-space: nowrap;
                    padding: 11px 12px;
                    vertical-align: middle;
                }

                /* TABLE BODY */
                .tags-data-page .tags-data-table tbody td {
                    font-size: 12px;
                    vertical-align: middle;
                    white-space: nowrap;
                }

                /* QR CODE CONTAINER */
                .tags-data-page .tag-qr-container {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    min-width: 120px;
                    min-height: 115px;
                    padding: 5px;
                }

                /* QR IMAGE */
                .tags-data-page .tag-qr-image {
                    width: 75px;
                    height: 75px;
                    display: block;
                    object-fit: contain;
                    image-rendering: pixelated;
                    background: #ffffff;
                }

                /* SERIAL NUMBER */
                .tags-data-page .tag-qr-serial {
                    margin-top: 4px;
                    font-size: 11px;
                    font-weight: 700;
                    text-align: center;
                    white-space: nowrap;
                    color: #203b70;
                }

                /* DEPARTMENT ... FAIR PRICE SHOP: "code - name" */
                .tags-data-page td.td-party { min-width: 190px; max-width: 280px; white-space: normal; text-align: left; }
                .tags-data-page .tag-party { font-size: 12.5px; line-height: 1.35; color: #344054; }
                .tags-data-page .tag-party strong { color: #101828; }
                [data-theme="dark"] .tags-data-page .tag-party { color: #c7d2e6; }
                [data-theme="dark"] .tags-data-page .tag-party strong { color: #fff; }

                /* QR COLUMN */
                .tags-data-page .tags-data-table tbody td:nth-child(7) {
                    text-align: center;
                    vertical-align: middle;
                }

                /* DATATABLE */
                /* while the rest of the records load, hide the "of 100 entries" count */
                .tags-data-page.is-partial .tags-data-table + .dataTables_info,
                .tags-data-page.is-partial .dataTables_wrapper > .dataTables_info { visibility: hidden; }
                .tags-data-page .dataTables_wrapper {
                    width: 100%;
                }

                .tags-data-page .dataTables_wrapper .dataTables_paginate {
                    margin-top: 10px;
                }

                .tags-data-page .dataTables_wrapper .dataTables_filter input {
                    margin-left: 8px;
                }

                /* DARK THEME */
                [data-theme="dark"] .tags-data-page .tags-total-card,
                [data-theme="dark"] .tags-data-page .card {
                    background: #17243b;
                    color: #e5ecf8;
                }

                [data-theme="dark"] .tags-data-page .tags-data-table tbody td {
                    background: #17243b;
                    color: #d6e0f1;
                    border-color: #30415f;
                }

                [data-theme="dark"] .tags-data-page .tag-qr-serial {
                    color: #ffffff;
                }

                [data-theme="dark"] .tags-data-page .dataTables_wrapper,
                [data-theme="dark"] .tags-data-page .dataTables_info,
                [data-theme="dark"] .tags-data-page .dataTables_length,
                [data-theme="dark"] .tags-data-page .dataTables_filter {
                    color: #c5d1e5;
                }

                [data-theme="dark"] .tags-data-page .dataTables_wrapper input,
                [data-theme="dark"] .tags-data-page .dataTables_wrapper select {
                    background: #101a30;
                    color: #e5ecf8;
                    border: 1px solid #405273;
                    border-radius: 5px;
                }

                [data-theme="dark"] .tags-data-page .text-muted {
                    color: #aabbd3 !important;
                }

                /* RECENTLY ADDED RFID CARD */

                .tags-data-page .tags-latest-card {
                    border-radius: 13px;
                    background: var(--bs-card-bg, #fff);
                    color: inherit;
                    cursor: pointer;
                    transition: all .2s ease;
                    border: 1px solid transparent !important;
                }

                .tags-data-page .tags-latest-card:hover {
                    transform: translateY(-3px);
                    box-shadow: 0 6px 18px rgba(32, 59, 112, .15) !important;
                }

                .tags-data-page .tags-latest-card:disabled {
                    cursor: not-allowed;
                    opacity: .65;
                }

                .tags-data-page .tags-latest-card.latest-selected {
                    border: 1px solid #3157a4 !important;
                    background: rgba(49, 87, 164, .06);
                }

                .tags-data-page .latest-tag-serial {
                    color: #203b70;
                    font-size: 16px;
                    overflow-wrap: anywhere;
                }

                .tags-data-page .latest-tag-date {
                    font-size: 12px;
                    color: #6c757d;
                }

                .tags-data-page .latest-tag-hint {
                    display: block;
                    margin-top: 7px;
                    color: #3157a4;
                    font-size: 11px;
                }

                .tags-data-page .tags-latest-icon {
                    width: 52px;
                    height: 52px;
                    flex-shrink: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 14px;
                    background: rgba(49, 87, 164, .11);
                    color: #3157a4;
                    font-size: 27px;
                }

                /* MISSING SERIAL NUMBERS CARD */
                .tags-data-page .tags-missing-card { border-left: 4px solid #dc3545 !important; }
                .tags-data-page .tags-missing-card.is-ok { border-left-color: #198754 !important; }
                .tags-data-page .tags-missing-card:disabled { opacity: 1; cursor: default; }
                .tags-data-page .missing-count { color: #b42318; font-size: 16px; }
                .tags-data-page .tags-missing-card.is-ok .missing-count { color: #198754; }
                .tags-data-page .tags-missing-icon {
                    width: 52px; height: 52px; flex-shrink: 0;
                    display: flex; align-items: center; justify-content: center;
                    border-radius: 14px; font-size: 27px;
                    background: rgba(220, 53, 69, .1); color: #dc3545;
                }
                .tags-data-page .tags-missing-card.is-ok .tags-missing-icon {
                    background: rgba(25, 135, 84, .1); color: #198754;
                }

                /* MISSING SERIAL NUMBERS MODAL */
                .tags-data-page .missing-modal-dialog { max-width: 760px; }
                .tags-data-page .missing-table-wrap {
                    max-height: 52vh; overflow-y: auto;
                    border: 1px solid #e1e8f5; border-radius: 10px;
                }
                .tags-data-page .missing-table thead th {
                    position: sticky; top: 0; z-index: 1;
                    background: #203b70 !important; color: #fff !important;
                    font-size: 12px; font-weight: 700; padding: 10px 12px;
                }
                .tags-data-page .missing-table td { font-size: 12.5px; padding: 9px 12px; vertical-align: middle; }
                .tags-data-page .missing-pill {
                    display: inline-block; min-width: 36px; padding: 2px 10px; border-radius: 20px;
                    background: rgba(220, 53, 69, .1); color: #b42318; font-weight: 700; font-size: 12px; text-align: center;
                }
                [data-theme="dark"] .tags-data-page .missing-table td { color: #dbe5f5; border-color: #2a3a57; }
                [data-theme="dark"] .tags-data-page .missing-table-wrap { border-color: #2a3a57; }

                /* DARK MODE - LATEST CARD */

                [data-theme="dark"] .tags-data-page .tags-latest-card {
                    background: #17243b;
                    color: #e5ecf8;
                }

                [data-theme="dark"] .tags-data-page .tags-latest-card.latest-selected {
                    background: #203858;
                    border-color: #6c9cff !important;
                }

                [data-theme="dark"] .tags-data-page .latest-tag-serial {
                    color: #ffffff;
                }

                [data-theme="dark"] .tags-data-page .latest-tag-date {
                    color: #b8c7dd;
                }

                [data-theme="dark"] .tags-data-page .latest-tag-hint {
                    color: #8eb5ff;
                }

                /* ==========================================
                   RECENT RFID TAGS MODAL
                ========================================== */
                .tags-data-page .recent-tags-modal-backdrop {
                    position: fixed;
                    inset: 0;
                    z-index: 99999;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 20px;
                    background: rgba(0, 0, 0, .65);
                }

                .tags-data-page .recent-tags-modal-dialog {
                    width: 100%;
                    max-width: 1500px;
                    max-height: 95vh;
                }

                .tags-data-page .recent-tags-modal-content {
                    display: flex;
                    flex-direction: column;
                    max-height: 95vh;
                    overflow: hidden;
                    border-radius: 14px;
                    background: #fff;
                    color: #212529;
                    box-shadow: 0 15px 50px rgba(0, 0, 0, .25);
                }

                .tags-data-page .recent-tags-modal-header,
                .tags-data-page .recent-tags-modal-footer {
                    flex: 0 0 auto;
                    padding: 16px 20px;
                    border-bottom: 1px solid #e9edf3;
                }

                .tags-data-page .recent-tags-modal-footer {
                    justify-content: flex-end;
                    border-top: 1px solid #e9edf3;
                    border-bottom: 0;
                }

                .tags-data-page .recent-tags-modal-content .modal-body {
                    overflow: auto;
                    padding: 20px;
                }

                .tags-data-page .recent-modal-summary {
                    padding: 18px;
                    border: 1px solid #e1e8f5;
                    border-radius: 10px;
                    background: #f1f5fc;
                }

                .tags-data-page .recent-modal-table thead th {
                    background: #203b70 !important;
                    color: #fff !important;
                    font-size: 12px;
                    font-weight: 700;
                    padding: 11px 12px;
                    white-space: nowrap;
                }

                .tags-data-page .recent-modal-table tbody td {
                    font-size: 12px;
                    vertical-align: middle;
                    white-space: nowrap;
                }

                .tags-data-page .recent-modal-table-wrap {
                    width: 100%;
                }

                .tags-data-page .recent-tags-modal-content .dataTables_filter {
                    margin-bottom: 15px;
                }

                .tags-data-page .recent-tags-modal-content .dataTables_filter input {
                    margin-left: 8px;
                    padding: 7px 10px;
                    border: 1px solid #ced4da;
                    border-radius: 6px;
                }

                .tags-data-page .recent-tags-modal-content .dataTables_length select {
                    padding: 5px;
                    border-radius: 5px;
                }

                [data-theme="dark"] .tags-data-page .recent-tags-modal-content {
                    background: #17243b;
                    color: #e5ecf8;
                }

                [data-theme="dark"] .tags-data-page .recent-tags-modal-header,
                [data-theme="dark"] .tags-data-page .recent-tags-modal-footer {
                    border-color: #30415f;
                }

                [data-theme="dark"] .tags-data-page .recent-modal-summary {
                    background: #203858;
                    border-color: #405273;
                }

                [data-theme="dark"] .tags-data-page .recent-modal-table tbody td {
                    background: #17243b;
                    color: #d6e0f1;
                    border-color: #30415f;
                }

                [data-theme="dark"] .tags-data-page .recent-tags-modal-content .dataTables_wrapper,
                [data-theme="dark"] .tags-data-page .recent-tags-modal-content .dataTables_info,
                [data-theme="dark"] .tags-data-page .recent-tags-modal-content .dataTables_filter,
                [data-theme="dark"] .tags-data-page .recent-tags-modal-content .dataTables_length {
                    color: #d6e0f1;
                }

                [data-theme="dark"] .tags-data-page .recent-tags-modal-content input,
                [data-theme="dark"] .tags-data-page .recent-tags-modal-content select {
                    background: #101a30;
                    color: #fff;
                    border: 1px solid #405273;
                }

                [data-theme="dark"] .tags-data-page .recent-tags-modal-content .text-muted {
                    color: #aabbd3 !important;
                }

                /* RESPONSIVE */
                @media (max-width: 767px) {
                    .tags-data-page .recent-tags-modal-backdrop {
                        padding: 8px;
                    }

                    .tags-data-page .recent-tags-modal-dialog,
                    .tags-data-page .recent-tags-modal-content {
                        max-height: 98vh;
                    }

                    .tags-data-page .recent-tags-modal-content .modal-body {
                        padding: 12px;
                    }

                    .tags-data-page .tags-total-card {
                        margin-bottom: 10px;
                    }

                    .tags-data-page .tags-data-table thead th {
                        padding: 9px;
                    }

                    .tags-data-page .tag-qr-image {
                        width: 65px;
                        height: 65px;
                    }
                }
            `}</style>
    </div>
  );
}

export default TagsData;