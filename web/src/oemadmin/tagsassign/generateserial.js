import React, { useState, useEffect, useRef } from "react";
import "../../assets/css/admin-page-theme.css";
import ReactDOM from "react-dom/client";
import Helmet from "react-helmet";
import { format, parseISO } from "date-fns";
import $ from "jquery";
import Popper from "popper.js";
import axios from "axios";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Select from "react-select";

import DatePicker from "react-datepicker";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import jsPDF from "jspdf";
import QRCode from "qrcode";
//Datatable Modules
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";
import "./../../assets/css/bootstrap.min.css";
import "./../../assets/css/icons.min.css";
import "./../../assets/css/app.min.css";
import "./../../assets/libs/jquery/jquery.min.js";
import "./../../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "./../../assets/libs/metismenu/metisMenu.min.js";
import "./../../assets/libs/simplebar/simplebar.min.js";
import "./../../assets/libs/node-waves/waves.min.js";
import "./../../assets/libs/apexcharts/apexcharts.min.js";
import "./../../assets/js/pages/dashboard.init.js";
//import './../assets/js/app.js';

import SideMenu from "./../../includes/oemadmin/sidemenu";
import { can } from "./../../common/permissions.js";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import ImgError from "./../../images/error.png";
import ImgInfo from "./../../images/info.png";
import Gears from "./../../images/gears.gif";

import Image1 from "./../../images/img1.png";
import Image2 from "./../../images/img2.png";
import { currentState } from "./../../common/stateConfig.js";

import { titleCase, increaseErrorID } from "./../../common/functions.js";
import { notify } from "../../common/notify.js";

// for values put into DataTables HTML
const escapeHtml = (value) =>
  String(value === undefined || value === null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

// Small, scoped styles so the page looks consistent with the admin theme
const pageStyles = `
  .ugs-card { border: 1px solid #e9ecef; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .ugs-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px;
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .ugs-title { font-size: 17px; font-weight: 600; margin: 0; color: #1f2937; }
  .ugs-subtitle { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .ugs-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .ugs-hint { font-size: 12px; color: #6b7280; margin-top: 4px; }
  .ugs-error { display: flex; align-items: center; gap: 8px; color: #b42318; background: #fef3f2; border: 1px solid #fecdca;
    border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 16px; }
  .ugs-field-error { color: #b42318; font-size: 12px; margin-top: 4px; }
  .ugs-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-top: 4px; }
  .ugs-count { display: inline-block; min-width: 24px; text-align: center; padding: 2px 8px; border-radius: 12px;
    background: #eef2ff; color: #3b4cca; font-weight: 600; font-size: 12px; margin-left: 6px; }
  .ugs-date { font-size: 13px; color: #6b7280; }
  .ugs-last-card { border-left: 4px solid #556ee6; }
  /* left: Generate + Serial format stacked; right: Last generated, stays in view while scrolling */
  .ugs-card { margin-bottom: 20px; }
  @media (min-width: 1200px) {
    .ugs-last-card { position: sticky; top: 90px; }
  }
  .ugs-last { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
  .ugs-last-qr { display: flex; flex-direction: column; align-items: center; padding: 8px; border: 1px solid #e9ecef;
    border-radius: 8px; background: #fff; }
  .ugs-last-qr img { width: 110px; height: 110px; display: block; }
  .ugs-last-qr span { font-size: 11px; font-weight: 700; color: #1f2937; margin-top: 4px; word-break: break-all; }
  .ugs-last-info { flex: 1 1 150px; min-width: 0; }
  .ugs-last-label { font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #6b7280; }
  .ugs-last-serial { font-size: 18px; font-weight: 700; color: #1f2937; word-break: break-all; }
  .ugs-last-next { font-size: 15px; font-weight: 700; color: #198754; word-break: break-all; }
  .ugs-last-date { font-size: 12px; color: #6b7280; margin-top: 2px; }
  .ugs-last-empty { font-size: 13px; color: #6b7280; padding: 12px 0; }
  .ugs-table thead th { background: #f8f9fa; color: #374151; font-weight: 600; font-size: 13px; white-space: nowrap; }
  .ugs-table tbody td { font-size: 13px; vertical-align: middle; }
  .ugs-stats { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
  .ugs-stat { flex: 1 1 160px; border: 1px solid #e9ecef; border-radius: 6px; padding: 10px 14px; background: #f9fafb; }
  .ugs-stat strong { display: block; font-size: 20px; color: #1f2937; line-height: 1.2; }
  .ugs-stat span { font-size: 12px; color: #6b7280; }
  .ugs-tabs { border-bottom: 1px solid #e9ecef; margin-bottom: 16px; }
  .ugs-tabs .nav-link { color: #6b7280; font-weight: 600; font-size: 14px; border: 0; border-bottom: 2px solid transparent;
    padding: 10px 18px; background: transparent; }
  .ugs-tabs .nav-link.active { color: #556ee6; border-bottom-color: #556ee6; background: transparent; }
  .ugs-sizes { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; padding: 8px 0; }
  .ugs-size { flex: 1 1 120px; max-width: 150px; border: 1px solid #d1d5db; background: #fff; border-radius: 8px;
    padding: 16px 8px; text-align: center; cursor: pointer; transition: background .15s, border-color .15s; }
  .ugs-size:hover { background: #f9fafb; }
  .ugs-size:focus-visible { outline: 2px solid #556ee6; outline-offset: 2px; }
  .ugs-size strong { display: block; font-size: 20px; color: #1f2937; }
  .ugs-size span { font-size: 12px; color: #6b7280; }
  .ugs-size.active { border-color: #556ee6; background: #eef2ff; }
  .ugs-size.active strong { color: #3b4cca; }
`;

function OEMTagsGenerateSerial() {
  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");
  let DATE_FORMAT = localStorage.getItem("DATE_FORMAT");
  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");
  let CLIENT_CLIENTID = localStorage.getItem("USER_CLIENTID")
    ? localStorage.getItem("USER_CLIENTID")
    : "";
  let current_date = "";
  let current = new Date();
  const userNameLog = localStorage.getItem("UserName");
  const adminRoleLog = localStorage.getItem("AdminRole");
  const [date, setDate] = useState("");

  useEffect(() => {
    current_date = format(new Date(), DAY_DATE_FORMAT);
    setDate(current_date);
    //getPartialDealerTable();
    //getFCITable();
    const interval = setInterval(() => {
      current_date = format(new Date(), DAY_DATE_FORMAT);
      setDate(current_date);
    }, 1000);
    return () => clearInterval(interval);
  }, []);
  const tableElRef = useRef(null); // HTML element
  const dataTableRef = useRef(null);
  const [uniqueSerialNoList, setUniqueSerialNoList] = useState([]);
  useEffect(() => {
    $.fn.dataTable.ext.errMode = "console";
    const $table = $(tableElRef.current).DataTable({
      processing: true,
      serverSide: true,
      paging: true,
      searching: true,
      responsive: true,
      language: {
        search: "Search:",
        searchPlaceholder: "Unique serial no...",
        emptyTable: "No serial numbers generated yet",
        zeroRecords: "No matching serial numbers found",
        processing: "Loading...",
      },
      ajax: {
        url: `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/getPaginatedTags`,
        type: "POST",
        contentType: "application/json",
        data: function (d) {
          //d.ClientID = CLIENT_ID;
          return JSON.stringify(d);
        },
        dataSrc: function (json) {
          return json.data;
        },
      },
      columns: [
        {
          data: null,
          orderable: false,
          searchable: false,
          render: function (data, type, row, meta) {
            // Simple row number (works across pages)
            return meta.settings._iDisplayStart + meta.row + 1;
          },
        },
        {
          data: "UniqueSerialNo",
          render: function (data) {
            return `
            <div style="text-align:center">
                <input 
                    type="checkbox" 
                    class="battery-select"
                    value="${data}"
                />
                <br/>

                <img 
                    class="qr-img"
                    src="https://api.qrserver.com/v1/create-qr-code/?size=70x70&data=${encodeURIComponent(data)}" 
                    style="cursor:pointer"
                />

                <br/>
                <span style="font-size:12px; font-weight:bold; word-break:break-all;">
                    ${data}
                </span>
            </div>
        `;
          },
        },
        { data: "UniqueSerialNo" },
        {
          data: "CSNo",
          orderable: false,
          render: (data) => escapeHtml(data || "-"),
        },
        {
          data: "SeasonURfid",
          orderable: false,
          render: (data) => escapeHtml(data || "-"),
        },
        {
          data: "DateCreated",
          render: function (data) {
            if (!data) return "";
            const date = new Date(data);
            // ✅ ADD +5:30
            //date.setHours(date.getHours() - 5);
            //date.setMinutes(date.getMinutes() - 30);

            const day = String(date.getDate()).padStart(2, "0");
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const year = date.getFullYear();
            const hours = String(date.getHours() % 12 || 12).padStart(2, "0");
            const minutes = String(date.getMinutes()).padStart(2, "0");
            const seconds = String(date.getSeconds()).padStart(2, "0");
            const ampm = date.getHours() >= 12 ? "PM" : "AM";
            return `${day}-${month}-${year} ${hours}:${minutes}:${seconds} ${ampm}`;
          },
        },
        ...(can("GenerateSerial", "delete")
          ? [
              {
                data: "UniqueSerialNo",
                orderable: false,
                searchable: false,
                className: "text-center",
                render: (data, type) =>
                  type !== "display"
                    ? ""
                    : `<button type="button" class="btn btn-sm btn-outline-danger ugs-del-btn"
                         data-serial="${escapeHtml(data)}" title="Delete this serial no">
                         <i class="fa fa-trash"></i> Delete
                       </button>`,
              },
            ]
          : []),
      ],
    });
    // Delete button in a row (also works inside responsive child rows)
    const onDeleteClick = function () {
      const serial = $(this).attr("data-serial");
      if (serial && askDeleteRef.current) askDeleteRef.current(serial);
    };
    $(document).on("click", ".ugs-del-btn", onDeleteClick);
    // Re-check any previously selected serials whenever the table redraws (e.g. on paging)
    $table.on("draw", function () {
      uniqueSerialNoList.forEach((serial) => {
        $(`.battery-select[value="${serial}"]`).prop("checked", true);
      });
    });
    dataTableRef.current = $table;
    return () => {
      $(document).off("click", ".ugs-del-btn", onDeleteClick);
      $table.destroy();
    };
  }, []);

  useEffect(() => {}, []);

  // fromSerial / toSerial must be full serials (APRFID-00000001): the backend
  // compares the text, so plain numbers would match nothing
  const getTagsTableFromTo = async (fromSerial, toSerial) => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/getAllFromToPaginatedTags/${fromSerial}/${toSerial}`,
      );
      const rows = Array.isArray(response.data) ? response.data : [];
      const serials = rows.map((row) => row.UniqueSerialNo);

      // ✅ properly update state (was mutating a plain array before, so React
      // never re-rendered and printQrCode always saw an empty list)
      setUniqueSerialNoList(serials);

      // Reflect the selection visually on whichever rows are currently rendered
      serials.forEach((serial) => {
        $(`.battery-select[value="${serial}"]`).prop("checked", true);
      });

      return serials;
    } catch (e) {
      const response1 = await axios.post(
        `http://${API_HOST}:${API_PORT}/errorRoutes`,
        {
          ErrorMessage: e.message,
          FormName: "GenerateQRCode",
          FunctionName: "getTagsTableFromTo",
          Added_On: current,
        },
      );
      console.log(e);
      return [];
    } finally {
      setLoadingFCI(false);
    }
  };
  const [activeSerialTab, setActiveSerialTab] = useState("duplicate");
  const [fromUnique, setFromUnique] = useState("");
  const [toUnique, setToUnique] = useState("");
  const [loadingFCI, setLoadingFCI] = useState(false);
  const [modalState, setModalState] = useState(false);
  const handleShowSucess = () => {
    setModalState("modal-delete");
  };

  // result of the last Generate, shown at the top of the Generate card
  // { type: "success" | "error", text } or null
  const [generateResult, setGenerateResult] = useState(null);
  const handleCloseGears = () => {
    setModalState("close");
  };
  const handleClose = async () => {
    setModalState("close");
  };

  const inputCIDRef = useRef();
  const inputFSNRef = useRef();
  const inputTSNRef = useRef();
  const [errClientID, setErrClientID] = useState("");

  const [errFromUnique, setErrFromUnique] = useState("");
  const [errToUnique, setErrToUnique] = useState("");

  // ===== UNIQUE SERIAL NO FORMAT + SEASON (entered on this page, saved on the server) =====
  // The active format comes from uniqueSerialRoutes/getSerialSettings. Every save adds a
  // new record on the server; all Generates use the active one until it is changed.
  // LEGACY_FORMAT is only used when the server does not have the settings API yet.
  const LEGACY_FORMAT = {
    SerialPrefix: "APRFID-",
    SerialDigits: 8,
    SerialStartNo: 1,
    CSNo: "",
    SeasonPrefix: "",
    SeasonDigits: 5,
    SeasonStartNo: 1,
  };
  const EMPTY_DRAFT = {
    SerialPrefix: "",
    SerialDigits: "",
    SerialStartNo: "1",
    CSNo: "",
    SeasonFrom: "", // full Season URFID, e.g. AP26K000301001
    SeasonTo: "", // full Season URFID, e.g. AP26K000304500
  };
  const [serialFormat, setSerialFormat] = useState(LEGACY_FORMAT);
  const [settingsLoaded, setSettingsLoaded] = useState(false); // false = server has no settings API yet
  const [formatMissing, setFormatMissing] = useState(false); // true = API there, but no format entered yet
  const [settingsError, setSettingsError] = useState(""); // why getSerialSettings failed
  const [nextSerialNo, setNextSerialNo] = useState(null);
  // Season URFID range state from the server: { next, nextText, remaining, exhausted, noRange } or null
  const [seasonState, setSeasonState] = useState(null);
  const seasonBlocked = Boolean(settingsLoaded && !formatMissing && seasonState && (seasonState.exhausted || seasonState.noRange));

  const SERIAL_PREFIX = serialFormat.SerialPrefix;
  const SERIAL_DIGITS = Number(serialFormat.SerialDigits) || 8;

  // accepts 1, 00000001 or <prefix>00000001 and returns the number (NaN if invalid)
  const serialToNumber = (value) => {
    let v = String(value || "").trim().toUpperCase();
    if (v.startsWith(SERIAL_PREFIX.toUpperCase())) {
      v = v.slice(SERIAL_PREFIX.length);
    }
    return new RegExp(`^\\d{1,${SERIAL_DIGITS}}$`).test(v) ? Number(v) : NaN;
  };

  const numberToSerial = (n) =>
    `${SERIAL_PREFIX}${String(n).padStart(SERIAL_DIGITS, "0")}`;

  const seasonToText = (n, fmt = serialFormat) =>
    `${fmt.SeasonPrefix}${String(n).padStart(Number(fmt.SeasonDigits) || 1, "0")}`;

  // "AP26K000301001" -> { prefix: "AP26K", digits: 9, number: 301001 } (same rule as the server)
  const splitUrfid = (value) => {
    const v = String(value || "").trim().toUpperCase();
    const m = v.match(/^([A-Z0-9/-]*?[A-Z/-])?(\d+)$/);
    return m ? { prefix: m[1] || "", digits: m[2].length, number: Number(m[2]) } : null;
  };

  // count of Season URFIDs in the draft From - To range, or an error text
  const draftSeasonInfo = () => {
    const f = splitUrfid(formatDraft.SeasonFrom);
    const t = splitUrfid(formatDraft.SeasonTo);
    if (!formatDraft.SeasonFrom && !formatDraft.SeasonTo) return null;
    if (!f || !t) return { error: "Enter full Season URFIDs, e.g. AP26K000301001" };
    if (f.prefix !== t.prefix || f.digits !== t.digits) return { error: "From and To must have the same format and length" };
    if (t.number < f.number) return { error: "To must be greater than or equal to From" };
    return { count: t.number - f.number + 1 };
  };

  // ----- format editor (Serial prefix / digits / start, CS No, Season URFID From - To) -----
  const [formatEditing, setFormatEditing] = useState(false);
  const [formatDraft, setFormatDraft] = useState(EMPTY_DRAFT);
  const [formatSaving, setFormatSaving] = useState(false);
  const [formatResult, setFormatResult] = useState(null); // { type, text }

  const startFormatEdit = () => {
    setFormatDraft(
      formatMissing
        ? EMPTY_DRAFT
        : {
            ...serialFormat,
            SerialDigits: String(serialFormat.SerialDigits),
            // a new format usually starts at 1; the server never re-uses a number
            SerialStartNo: "1",
            // the range in use; type the new range from the government here
            SeasonFrom: serialFormat.SeasonFrom || "",
            SeasonTo: serialFormat.SeasonTo || "",
          },
    );
    setFormatResult(null);
    setFormatEditing(true);
  };

  // ----- history of saved formats -----
  const [formatHistory, setFormatHistory] = useState(null); // null = not loaded
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadFormatHistory = async () => {
    setHistoryLoading(true);
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/getSerialSettingsHistory`,
      );
      setFormatHistory(Array.isArray(response.data?.data) ? response.data.data : []);
    } catch (e) {
      console.log(e);
      setFormatHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const toggleHistory = () => {
    const open = !historyOpen;
    setHistoryOpen(open);
    if (open) loadFormatHistory();
  };

  const saveSerialFormat = async () => {
    setFormatSaving(true);
    setFormatResult(null);
    try {
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/saveSerialSettings`,
        {
          SerialPrefix: String(formatDraft.SerialPrefix || "").trim().toUpperCase(),
          SerialDigits: formatDraft.SerialDigits,
          SerialStartNo: formatDraft.SerialStartNo,
          CSNo: String(formatDraft.CSNo || "").trim(),
          SeasonFrom: String(formatDraft.SeasonFrom || "").trim().toUpperCase(),
          SeasonTo: String(formatDraft.SeasonTo || "").trim().toUpperCase(),
          UserName: localStorage.getItem("USER_USERNAME") || "",
        },
      );
      if (response.data?.success === false) {
        throw Object.assign(new Error(response.data.message || "Save failed"), { response });
      }
      setFormatEditing(false);
      setFormatResult({ type: "success", text: "Serial format saved. All new serial numbers will use it until you change it." });
      setFromUnique("");
      setToUnique("");
      await loadLastSerial();
      if (historyOpen) loadFormatHistory();
    } catch (e) {
      console.log(e);
      setFormatResult({
        type: "error",
        text: e?.response?.data?.message || "Unable to save the serial format",
      });
    } finally {
      setFormatSaving(false);
    }
  };

  // ===== LAST GENERATED SERIAL NO =====
  // The backend always returns serials sorted by UniqueSerialNo ascending, and
  // new serials are always APRFID- + 8 zero-padded digits, so the last row of
  // a search for "APRFID-" is the highest (last generated) serial.
  // Two small requests: one to count, one to read that last row.
  const [lastSerial, setLastSerial] = useState(null); // { serial, number, date, qr }
  const [lastSerialLoading, setLastSerialLoading] = useState(true);
  const [lastSerialError, setLastSerialError] = useState("");

  // Reads the saved format + last serial + next Season URFID number from the server.
  // Falls back to the old lookup (loadLastSerialLegacy) if the server has no settings API yet.
  const loadLastSerial = async () => {
    setLastSerialLoading(true);
    setLastSerialError("");
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/getSerialSettings`,
        { silentProgress: true },
      );
      const data = response.data?.data;
      if (!data || response.data?.success === false) throw new Error("No settings API");

      setSettingsLoaded(true);
      setSettingsError("");
      if (!data.settings) {
        // nothing entered yet: open the format form, nothing can be generated
        setFormatMissing(true);
        setNextSerialNo(null);
        setSeasonState(null);
        setLastSerial(null);
        if (can("GenerateSerial", "edit")) {
          setFormatDraft(EMPTY_DRAFT);
          setFormatEditing(true);
        }
        return;
      }

      const fmt = {
        ...data.settings,
        SerialDigits: Number(data.settings.SerialDigits),
        SeasonDigits: Number(data.settings.SeasonDigits),
      };
      setSerialFormat(fmt);
      setFormatMissing(false);
      setNextSerialNo(data.nextSerialNo ?? null);
      setSeasonState(data.season || null);

      const row = data.lastSerial;
      if (!row || !row.UniqueSerialNo) {
        setLastSerial(null);
        return;
      }
      const qr = await QRCode.toDataURL(row.UniqueSerialNo, { margin: 1, width: 140 });
      setLastSerial({
        serial: row.UniqueSerialNo,
        number: Number(row.number),
        date: row.DateCreated,
        csNo: row.CSNo,
        seasonURfid: row.SeasonURfid,
        qr,
      });
    } catch (e) {
      console.log(e);
      const status = e?.response?.status;
      setSettingsError(
        !e?.response
          ? "The server did not answer (check that the backend is running)."
          : status === 404
            ? "Route not found (404): uniqueSerialRoutes/getSerialSettings is not on the server. Update uniqueserialRouter.js and restart the backend."
            : `Server error (${status}): ${e.response.data?.message || "see the backend console"}. ` +
              "If the table is missing, run uniqueserial_settings.sql.",
      );
      setSettingsLoaded(false);
      await loadLastSerialLegacy();
    } finally {
      setLastSerialLoading(false);
    }
  };

  const loadLastSerialLegacy = async () => {
    const url = `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/getPaginatedTags`;
    const body = (start) => ({
      draw: 1,
      start,
      length: 1,
      search: { value: SERIAL_PREFIX, regex: false },
      order: [],
      columns: [],
    });
    setLastSerialLoading(true);
    setLastSerialError("");
    try {
      const first = await axios.post(url, body(0), { silentProgress: true });
      const count = Number(first.data?.recordsFiltered ?? first.data?.recordsTotal ?? 0);
      if (!count) {
        setLastSerial(null);
        return;
      }
      const res =
        count === 1 ? first : await axios.post(url, body(count - 1), { silentProgress: true });
      const row = res.data?.data?.[0];
      if (!row || !row.UniqueSerialNo) {
        setLastSerial(null);
        return;
      }
      const qr = await QRCode.toDataURL(row.UniqueSerialNo, { margin: 1, width: 140 });
      setLastSerial({
        serial: row.UniqueSerialNo,
        number: serialToNumber(row.UniqueSerialNo),
        date: row.DateCreated,
        qr,
      });
    } catch (e) {
      console.log(e);
      setLastSerialError("Unable to load the last generated serial no");
    } finally {
      setLastSerialLoading(false);
    }
  };

  useEffect(() => {
    loadLastSerial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // fills From with the next serial after the last generated one
  const applyNextSerial = () => {
    const next =
      settingsLoaded && nextSerialNo >= 1
        ? nextSerialNo
        : lastSerial && lastSerial.number >= 0
          ? lastSerial.number + 1
          : null;
    if (!next) return;
    setFromUnique(numberToSerial(next));
    setErrFromUnique("");
    if (inputTSNRef.current) inputTSNRef.current.focus();
  };

  // Validates the From / To boxes and shows the error under the right box.
  // Returns the range in both forms, or null when the input is invalid.
  const getSerialRange = () => {
    setErrFromUnique("");
    setErrToUnique("");
    const fromNum = serialToNumber(fromUnique);
    const toNum = serialToNumber(toUnique);

    if (String(fromUnique || "").trim() === "") {
      inputFSNRef.current.focus();
      setErrFromUnique("Enter The From Unique Serial No");
      return null;
    }
    if (!(fromNum >= 1)) {
      inputFSNRef.current.focus();
      setErrFromUnique(`Enter a number (e.g. 1) or a serial like ${numberToSerial(1)}`);
      return null;
    }
    if (String(toUnique || "").trim() === "") {
      inputTSNRef.current.focus();
      setErrToUnique("Enter The To Unique Serial No");
      return null;
    }
    if (!(toNum >= 1)) {
      inputTSNRef.current.focus();
      setErrToUnique(`Enter a number (e.g. 100) or a serial like ${numberToSerial(100)}`);
      return null;
    }
    if (toNum < fromNum) {
      inputTSNRef.current.focus();
      setErrToUnique("To Unique Serial No must be greater than or equal to From");
      return null;
    }
    return {
      fromNum,
      toNum,
      fromSerial: numberToSerial(fromNum),
      toSerial: numberToSerial(toNum),
    };
  };

  // ===== PDF PAGE SIZE (A4 / A3 / A2) =====
  // Portrait mm dimensions for each supported page size
  const PAGE_SIZES = {
    a2: { width: 420, height: 594 },
    a3: { width: 297, height: 420 },
    a4: { width: 210, height: 297 },
  };

  // No default page size - user must pick A4 or A3 each time from the modal
  const [paperSizeModalShow, setPaperSizeModalShow] = useState(false);
  const [paperSizeAction, setPaperSizeAction] = useState(null); // 'single' | 'all'
  const [chosenPaperSize, setChosenPaperSize] = useState(null); // null until user picks

  // Clears the current selection after a PDF has been generated/printed,
  // so previously selected tags don't stay selected for the next print.
  const resetSerialSelection = () => {
    setUniqueSerialNoList([]);
    $(".battery-select").prop("checked", false);
  };

  const openPaperSizeModal = (action) => {
    if (action === "single" && uniqueSerialNoList.length === 0) {
      notify.warning("Select the Tags for QR Code Printing");
      return;
    }
    setPaperSizeAction(action);
    setChosenPaperSize(null);
    setPaperSizeModalShow(true);
  };

  // For "Print All": fetches EVERY Unique Serial No from the database (not just
  // the checkboxes currently rendered on this page of the DataTable), using the
  // same server-side endpoint the table itself uses. NOTE: this backend passes
  // "length" straight into a raw SQL "LIMIT 0, <length>", and MySQL/MariaDB does
  // NOT accept -1 there (only some DB engines do) — so instead we send a very
  // large, valid limit that effectively returns every row in the table.
  const ALL_ROWS_LIMIT = 1000000000; // 1 billion — comfortably larger than any real table
  const getAllSerialsForPrintAll = async () => {
    try {
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/getPaginatedTags`,
        {
          draw: 1,
          start: 0,
          length: ALL_ROWS_LIMIT,
          search: { value: "", regex: false },
          order: [],
          columns: [],
        },
      );

      const rows =
        response.data && response.data.data ? response.data.data : [];
      const allSerials = Array.from(
        new Set(rows.map((row) => row.UniqueSerialNo)),
      );

      // Reflect the selection visually for whichever rows are currently rendered
      $(".battery-select").prop("checked", true);

      setUniqueSerialNoList(allSerials);

      return allSerials;
    } catch (e) {
      console.log(e);
      notify.warning(
        "Unable to fetch all Unique Serial No for printing. Please try again.",
      );
      return [];
    }
  };

  const handleConfirmPaperSizePrint = async () => {
    if (!chosenPaperSize) {
      return;
    }
    setPaperSizeModalShow(false);

    if (paperSizeAction === "single") {
      await printQrCode(chosenPaperSize);
    } else if (paperSizeAction === "all") {
      const allSerials = await getAllSerialsForPrintAll();
      await printQrCodeAll(chosenPaperSize, allSerials);
    }
  };

  // ===== DUPLICATE UNIQUE SERIAL NO RANGE MODAL =====
  const [duplicateModalShow, setDuplicateModalShow] = useState(false);
  const [duplicateSerialList, setDuplicateSerialList] = useState([]);
  const [duplicateSearchTerm, setDuplicateSearchTerm] = useState("");
  const [generatedNowList, setGeneratedNowList] = useState([]);
  const [generatedNowSearchTerm, setGeneratedNowSearchTerm] = useState("");

  // Formats a DateCreated value the same way the main DataTable column does
  // (dd-mm-yyyy hh:mm:ss AM/PM), for use in the duplicate/generated modal.
  const formatSerialDate = (data) => {
    if (!data) return "";
    const date = new Date(data);
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    const hours = String(date.getHours() % 12 || 12).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    const ampm = date.getHours() >= 12 ? "PM" : "AM";
    return `${day}-${month}-${year} ${hours}:${minutes}:${seconds} ${ampm}`;
  };

  // Splits a Unique Serial No like "APRFID-00000001" into its non-numeric
  // prefix ("APRFID-"), the zero-padded numeric part's width (8), and its
  // numeric value (1), so ranges can be compared/rebuilt.
  const parseSerial = (serialStr) => {
    const match = String(serialStr).match(/^(.*?)(\d+)$/);
    if (!match) {
      return { prefix: String(serialStr), digits: 0, value: NaN };
    }
    const [, prefix, numStr] = match;
    return { prefix, digits: numStr.length, value: parseInt(numStr, 10) };
  };

  // Given a requested From-To range and the list of Unique Serial Nos in that
  // range that already exist, works out the still-missing Unique Serial Nos
  // and groups them into contiguous sub-ranges (e.g. 601-700) so each block
  // can be generated on its own.
  const getMissingSerialRanges = (fromStr, toStr, existingSerials) => {
    const fromParsed = parseSerial(fromStr);
    const toParsed = parseSerial(toStr);

    // If we can't parse numbers out of the input, fall back to treating the
    // whole requested range as missing.
    if (isNaN(fromParsed.value) || isNaN(toParsed.value)) {
      return [{ from: fromStr, to: toStr, serials: [] }];
    }

    const existingValues = new Set(
      existingSerials
        .map((serial) => parseSerial(serial).value)
        .filter((v) => !isNaN(v)),
    );

    const digits = fromParsed.digits;
    const prefix = fromParsed.prefix;

    const ranges = [];
    let rangeStart = null;
    let rangeSerials = [];

    for (let v = fromParsed.value; v <= toParsed.value; v++) {
      if (!existingValues.has(v)) {
        if (rangeStart === null) {
          rangeStart = v;
        }
        rangeSerials.push(`${prefix}${String(v).padStart(digits, "0")}`);
      } else if (rangeStart !== null) {
        ranges.push({
          from: `${prefix}${String(rangeStart).padStart(digits, "0")}`,
          to: `${prefix}${String(v - 1).padStart(digits, "0")}`,
          serials: rangeSerials,
        });
        rangeStart = null;
        rangeSerials = [];
      }
    }

    if (rangeStart !== null) {
      ranges.push({
        from: `${prefix}${String(rangeStart).padStart(digits, "0")}`,
        to: `${prefix}${String(toParsed.value).padStart(digits, "0")}`,
        serials: rangeSerials,
      });
    }

    return ranges;
  };

  // Checks whether Unique Serial Nos already exist between fromVal and toVal.
  // Reuses the same endpoint used for "Select For PDF Print".
  const checkExistingSerialRange = async (fromVal, toVal) => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/getAllFromToPaginatedTags/${fromVal}/${toVal}`,
      );
      return Array.isArray(response.data) ? response.data : [];
    } catch (e) {
      console.log(e);
      return [];
    }
  };

  const selectSerialNo = async () => {
    setGenerateResult(null);
    const range = getSerialRange();
    if (range) {
      const serials = await getTagsTableFromTo(range.fromSerial, range.toSerial);

      if (serials.length === 0) {
        // shown in the message box at the top of the Generate card (no browser alert)
        setGenerateResult({
          type: "error",
          text:
            range.fromSerial === range.toSerial
              ? `${range.fromSerial} has not been generated yet, so there is nothing to print. Generate it first.`
              : `No Unique Serial No found from ${range.fromSerial} to ${range.toSerial}. Generate them first.`,
        });
        return;
      }

      // ✅ Serials are selected (uniqueSerialNoList state is set above).
      // We set the modal state directly rather than via openPaperSizeModal(),
      // because that helper re-checks uniqueSerialNoList.length from its own
      // render closure, which hasn't caught up with the setUniqueSerialNoList
      // call above yet — that stale check would incorrectly alert here even
      // though we already confirmed serials.length > 0 from the fetch itself.
      setPaperSizeAction("single");
      setChosenPaperSize(null);
      setPaperSizeModalShow(true);
    }
  };

  // shows the backend's reason (e.g. "Invalid From/To serial range") when generating fails
  const showGenerateError = (e) => {
    console.log(e);
    // range used up on the server: refresh so Generate is disabled
    if (e && e.response && e.response.data && e.response.data.seasonExhausted) loadLastSerial();
    setGenerateResult({
      type: "error",
      text:
        (e && e.response && e.response.data && e.response.data.message) ||
        "Unique Serial No not created. Please try again.",
    });
  };

  // success text from the createUniqueSerial response
  const generateSuccessText = (data, serialRange) => {
    const inserted = Number(data && data.insertedCount);
    const existing = Number(data && data.alreadyExistsCount);
    if (!Number.isFinite(inserted)) {
      return `Unique Serial Nos generated from ${serialRange.fromSerial} to ${serialRange.toSerial}.`;
    }
    let text = `${inserted} Unique Serial No${inserted === 1 ? "" : "s"} generated (${serialRange.fromSerial} to ${serialRange.toSerial}).`;
    if (data && data.seasonFrom) {
      text += ` Season URFID ${data.seasonFrom}${data.seasonTo && data.seasonTo !== data.seasonFrom ? ` to ${data.seasonTo}` : ""}`;
      text += data.CSNo ? `, CS No ${data.CSNo}.` : ".";
    }
    if (existing > 0) text += ` ${existing} already existed and were skipped.`;
    return text;
  };

  // ===== DELETE (single serial from the table, or the From-To range) =====
  const canDeleteSerial = can("GenerateSerial", "delete");
  // { mode: "single" | "range", serials?: [..], fromSerial?, toSerial?, count } or null
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const askDeleteRange = () => {
    setGenerateResult(null);
    const range = getSerialRange();
    if (!range) return;
    setDeleteConfirm({
      mode: "range",
      fromSerial: range.fromSerial,
      toSerial: range.toSerial,
      count: range.toNum - range.fromNum + 1,
    });
  };

  // used by the Delete button in each table row (see the DataTable effect)
  const askDeleteRef = useRef(null);
  askDeleteRef.current = (serial) => {
    setGenerateResult(null);
    setDeleteConfirm({ mode: "single", serials: [serial], count: 1 });
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      const body =
        deleteConfirm.mode === "single"
          ? { serials: deleteConfirm.serials }
          : { FromSerial: deleteConfirm.fromSerial, ToSerial: deleteConfirm.toSerial };
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/deleteUniqueSerials`,
        body,
      );
      const data = response.data || {};
      if (data.success === false) throw Object.assign(new Error(data.message), { response });

      const deleted = new Set((data.deleted || []).map(String));
      setUniqueSerialNoList((prev) => prev.filter((s) => !deleted.has(String(s))));
      let text = data.message || `${data.deletedCount || 0} serial number(s) deleted`;
      if (data.used && data.used.length) {
        text += `. In use: ${data.used.slice(0, 10).join(", ")}${data.usedCount > 10 ? " ..." : ""}`;
      }
      setGenerateResult({ type: data.deletedCount > 0 ? "success" : "error", text });
      if (dataTableRef.current) dataTableRef.current.ajax.reload(null, false);
      loadLastSerial();
    } catch (e) {
      console.log(e);
      setGenerateResult({
        type: "error",
        text: e?.response?.data?.message || "Unable to delete serial numbers",
      });
    } finally {
      setDeleting(false);
      setDeleteConfirm(null);
    }
  };

  // Season URFIDs are taken one after another from the saved government range (server side)
  const generatePayload = (serialRange) => ({
    FromNo: serialRange.fromNum,
    ToNo: serialRange.toNum,
    // older servers read these two names
    MaxNos: serialRange.fromNum,
    ToNos: serialRange.toNum,
  });

  const seasonBlockedText = () =>
    seasonState && seasonState.noRange
      ? "No Season URFID range is set. Change the Season URFID range (From - To) to generate serial numbers."
      : `All Season URFIDs from ${serialFormat.SeasonFrom} to ${serialFormat.SeasonTo} are used. ` +
        "Change the Season URFID range to generate more serial numbers.";

  const generateSerials = async () => {
    setGenerateResult(null);
    if (formatMissing) {
      setGenerateResult({ type: "error", text: "Enter the serial format first (Serial format & season below)." });
      return;
    }
    if (seasonBlocked) {
      setGenerateResult({ type: "error", text: seasonBlockedText() });
      return;
    }
    const serialRange = getSerialRange();
    if (serialRange) {
      // the backend creates every number in the range, so make sure a typo
      // (e.g. 1 to 99999999) does not create millions of serials by accident
      const count = serialRange.toNum - serialRange.fromNum + 1;
      if (
        count > 5000 &&
        !window.confirm(
          `This will generate ${count} Unique Serial Nos (${serialRange.fromSerial} to ${serialRange.toSerial}). Continue?`,
        )
      ) {
        return;
      }

      // ===== Check if this From-To range was already generated =====
      const existingTags = await checkExistingSerialRange(
        serialRange.fromSerial,
        serialRange.toSerial,
      );
      if (existingTags.length > 0) {
        // ✅ keep full objects (UniqueSerialNo + DateCreated) so the modal can show the date
        setDuplicateSerialList(existingTags);
        setDuplicateSearchTerm("");

        const existingSerials = existingTags.map((item) => item.UniqueSerialNo);

        // Generate only the still-missing Unique Serial No(s) in this range
        const missingRanges = getMissingSerialRanges(
          serialRange.fromSerial,
          serialRange.toSerial,
          existingSerials,
        );
        let newlyGenerated = [];
        if (missingRanges.some((range) => range.serials.length > 0)) {
          // one request for the whole range: the backend skips the serials that
          // already exist and gives the new ones running Season URFIDs
          try {
            const genRes = await axios.post(
              `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/createUniqueSerial`,
              generatePayload(serialRange),
            );
            if (genRes.data && Array.isArray(genRes.data.data)) {
              newlyGenerated = genRes.data.data;
            }
            if (genRes.data?.success === false) showGenerateError({ response: genRes });
            else if (newlyGenerated.length > 0) {
              setGenerateResult({ type: "success", text: generateSuccessText(genRes.data, serialRange) });
            }
          } catch (e) {
            showGenerateError(e);
          }
        }

        setGeneratedNowList(newlyGenerated);
        setGeneratedNowSearchTerm("");
        setDuplicateModalShow(true);

        if (newlyGenerated.length > 0 && dataTableRef.current) {
          dataTableRef.current.ajax.reload(null, false);
        }
        if (newlyGenerated.length > 0) loadLastSerial();
        return;
      }

      try {
        const response1 = await axios.post(
          `http://${API_HOST}:${API_PORT}/uniqueSerialRoutes/createUniqueSerial`,
          generatePayload(serialRange),
        );
        handleCloseGears();
        if (response1.data.success === true || response1.data.message === "Created") {
          if (dataTableRef.current) {
            dataTableRef.current.ajax.reload(null, false);
          }
          loadLastSerial();
          setGenerateResult({
            type: "success",
            text: generateSuccessText(response1.data, serialRange),
          });
        } else {
          showGenerateError({ response: { data: response1.data } });
        }
      } catch (e) {
        handleCloseGears();
        showGenerateError(e);
      }
    }
  };

  useEffect(() => {
    $(document).on("click", ".qr-img", function () {
      let checkbox = $(this).closest("div").find(".battery-select");
      checkbox.prop("checked", !checkbox.prop("checked")).trigger("change");
    });
    $(document).on("change", ".battery-select", function () {
      const serial = $(this).val();
      const checked = $(this).is(":checked");
      setUniqueSerialNoList((prev) => {
        if (checked) {
          return prev.includes(serial) ? prev : [...prev, serial];
        } else {
          return prev.filter((item) => item !== serial);
        }
      });
    });
    return () => {
      $(document).off("click", ".qr-img");
      $(document).off("change", ".battery-select");
    };
  }, []);

  // ===== QR label PDF (used by "Print selected" and "Print all") =====
  // Label: 50 x 18 mm, white, thin grey border, serial no on the left, QR code on the right.
  // A4 landscape = 5 labels per row (centred), 10 mm top margin. A3 / A2 fit more per row.
  const buildLabelsPdf = async (serials, pageSize) => {
    const selectedSize = PAGE_SIZES[pageSize] || PAGE_SIZES.a4;

    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: PAGE_SIZES[pageSize] ? pageSize : "a4",
    });

    // landscape dimensions (A4: 297 x 210)
    const pageWidth = selectedSize.height;
    const pageHeight = selectedSize.width;

    // Label size
    const labelWidth = 50;
    const labelHeight = 18;

    // Spacing
    const gapX = 5;
    const gapY = 5;

    // Top margin
    const marginY = 10;

    // Labels per row: 5 on A4, more on bigger pages
    const cols = Math.max(
      1,
      Math.floor((pageWidth - 2 * marginY + gapX) / (labelWidth + gapX)),
    );

    // Center labels horizontally
    const totalWidth = cols * labelWidth + (cols - 1) * gapX;
    const marginX = (pageWidth - totalWidth) / 2;

    // Maximum rows per page
    const maxRows = Math.floor(
      (pageHeight - 2 * marginY + gapY) / (labelHeight + gapY),
    );

    let x = marginX;
    let y = marginY;
    let col = 0;
    let row = 0;

    for (let i = 0; i < serials.length; i++) {
      const serial = String(serials[i]);

      const qrImage = await QRCode.toDataURL(serial, {
        margin: 0,
        color: {
          dark: "#000000",
          light: "#FFFFFF",
        },
      });

      // Background
      pdf.setFillColor(255, 255, 255);
      pdf.rect(x, y, labelWidth, labelHeight, "F");

      // Border
      pdf.setDrawColor(180);
      pdf.rect(x, y, labelWidth, labelHeight);

      // QR Code
      pdf.addImage(qrImage, "PNG", x + 34, y + 2, 15, 15);

      // Serial Number: size 10, made smaller only if a long serial would run into the QR code
      pdf.setFont("helvetica", "bold");
      let fontSize = 10;
      pdf.setFontSize(fontSize);
      while (fontSize > 5 && pdf.getTextWidth(serial) > 31) {
        fontSize -= 0.5;
        pdf.setFontSize(fontSize);
      }
      pdf.text(serial, x + 16, y + 10, {
        align: "center",
      });

      // Next column
      col++;
      if (col === cols) {
        col = 0;
        row++;
        x = marginX;
        y += labelHeight + gapY;
      } else {
        x += labelWidth + gapX;
      }

      // New page
      if (row >= maxRows && i < serials.length - 1) {
        pdf.addPage();
        x = marginX;
        y = marginY;
        row = 0;
        col = 0;
      }
    }

    return pdf;
  };

  const printQrCodeAll = async (sizeParam, serialsParam) => {
    const pageSize = sizeParam || chosenPaperSize;
    const serials =
      serialsParam && serialsParam.length > 0
        ? serialsParam
        : uniqueSerialNoList;

    if (!pageSize) {
      notify.warning("Select A2, A3 or A4 Paper Size");
      return;
    }

    if (serials.length === 0) {
      notify.warning("Select The Tags for QR Code Printing");
      return;
    }

    const pdf = await buildLabelsPdf(serials, pageSize);
    pdf.save(`${pageSize.toUpperCase()}_RFID_Labels_All.pdf`);
    resetSerialSelection();
  };

  async function loadImageAsBase64(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.src = src;

      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);

        resolve(canvas.toDataURL("image/png"));
      };
    });
  }

  const printQrCode = async (sizeParam) => {
    const pageSize = sizeParam || chosenPaperSize;

    if (!pageSize) {
      notify.warning("Select A2, A3 or A4 Paper Size");
      return;
    }

    if (uniqueSerialNoList.length === 0) {
      notify.warning("Select the Tags for QR Code Printing");
      return;
    }

    const pdf = await buildLabelsPdf(uniqueSerialNoList, pageSize);
    pdf.save("RFID_Labels.pdf");
    resetSerialSelection();
  };

  const printQrCodeAP = async () => {
    if (uniqueSerialNoList.length === 0) {
      notify.warning("Select the Tags for QR Code Printing");
      return;
    }

    // left: PMGKAY (national scheme, same for every state)
    // right: AP keeps the APSCSCL seal (wide image); other states get their logo (square)
    const st = currentState();
    const isAP = st.code === "AP";
    const leftLogo = await loadImageAsBase64(Image1);
    const rightLogo = await loadImageAsBase64(isAP ? Image2 : st.logo);
    const govtText = `Govt. of ${st.name}`;
    const govtFont = govtText.length > 24 ? 5 : govtText.length > 20 ? 6 : 7;

    // A4 Landscape
    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    // A4 dimensions
    const pageWidth = 297;
    const pageHeight = 210;

    // Label size
    const labelWidth = 70;
    const labelHeight = 20;

    // Spacing
    const gapX = 5;
    const gapY = 5;

    // 3 labels per row
    const cols = 3;

    // Center labels horizontally
    const totalWidth = cols * labelWidth + (cols - 1) * gapX;
    const marginX = (pageWidth - totalWidth) / 2;

    // Top margin
    const marginY = 10;

    let x = marginX;
    let y = marginY;

    let col = 0;
    let row = 0;

    // Maximum rows per page
    const maxRows = Math.floor(
      (pageHeight - 2 * marginY + gapY) / (labelHeight + gapY),
    );

    for (let i = 0; i < uniqueSerialNoList.length; i++) {
      const serial = uniqueSerialNoList[i];

      const qrImage = await QRCode.toDataURL(serial, {
        margin: 0,
        color: {
          dark: "#000000",
          light: "#FFFAC2",
        },
      });

      // Background
      pdf.setFillColor(255, 250, 194);
      pdf.rect(x, y, labelWidth, labelHeight, "F");

      // Optional Border
      pdf.setDrawColor(180);
      pdf.rect(x, y, labelWidth, labelHeight);

      // Left Logo
      pdf.addImage(leftLogo, "PNG", x + 1, y + 5, 14, 14);

      // QR Code
      pdf.addImage(qrImage, "PNG", x + 40, y + 2, 15, 15);

      // Right Logo
      if (isAP) pdf.addImage(rightLogo, "PNG", x + 54, y + 7, 15, 10);
      else pdf.addImage(rightLogo, "PNG", x + 56.5, y + 7, 10, 10);

      // Serial Number
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(govtFont);

      pdf.text(govtText, x + 20, y + 5, {
        align: "center",
      });
      pdf.setFontSize(7);

      pdf.text(serial, x + 25, y + 16, {
        align: "center",
      });

      // Next column
      col++;

      if (col === cols) {
        col = 0;
        row++;

        x = marginX;
        y += labelHeight + gapY;
      } else {
        x += labelWidth + gapX;
      }

      // New page
      if (row >= maxRows && i < uniqueSerialNoList.length - 1) {
        pdf.addPage();

        x = marginX;
        y = marginY;

        row = 0;
        col = 0;
      }
    }

    pdf.save("RFID_Labels.pdf");
  };

  // ===== IMAGE LOADER =====
  async function loadImageAsBase64(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.src = src;

      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);

        resolve(canvas.toDataURL("image/png"));
      };
    });
  }

  function drawCropMarks(pdf, x, y, w, h) {
    const m = 4;

    pdf.setLineWidth(0.3);

    pdf.line(x - m, y, x, y);
    pdf.line(x, y - m, x, y);

    pdf.line(x + w, y - m, x + w, y);
    pdf.line(x + w, y, x + w + m, y);

    pdf.line(x - m, y + h, x, y + h);
    pdf.line(x, y + h, x, y + h + m);

    pdf.line(x + w, y + h, x + w + m, y + h);
    pdf.line(x + w, y + h, x + w, y + h + m);
  }

  // ---- UI helpers (display only) ----
  const matchesSearch = (item, term) =>
    item.UniqueSerialNo.toLowerCase().includes(term.toLowerCase());

  const filteredDuplicate = duplicateSerialList.filter((item) =>
    matchesSearch(item, duplicateSearchTerm),
  );
  const filteredGenerated = generatedNowList.filter((item) =>
    matchesSearch(item, generatedNowSearchTerm),
  );

  const PAPER_SIZE_OPTIONS = [
    { value: "a4", label: "A4", note: "210 × 297 mm" },
    { value: "a3", label: "A3", note: "297 × 420 mm" },
    { value: "a2", label: "A2", note: "420 × 594 mm" },
  ];

  const renderSerialRows = (rows, emptyText) =>
    rows.length === 0 ? (
      <tr>
        <td colSpan="3" className="text-center text-muted py-4">
          {emptyText}
        </td>
      </tr>
    ) : (
      rows.map((item, idx) => (
        <tr key={idx}>
          <td>{idx + 1}</td>
          <td>
            <strong>{item.UniqueSerialNo}</strong>
          </td>
          <td>{formatSerialDate(item.DateCreated)}</td>
        </tr>
      ))
    );

  return (
    <div>
      <style>{pageStyles}</style>

      {/* ---------- Existing / newly generated serials ---------- */}
      <Modal
        animation={false}
        show={duplicateModalShow}
        onHide={() => setDuplicateModalShow(false)}
        size="lg"
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title>
            <img
              src={ImgError}
              style={{ height: "24px", width: "14px", objectFit: "contain" }}
              alt="Warning"
            />{" "}
            Some serial numbers already exist
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="text-muted" style={{ fontSize: 13 }}>
            Part of the range <strong>{fromUnique}</strong> to{" "}
            <strong>{toUnique}</strong> was generated earlier. Only the missing
            numbers were created now.
          </p>

          <div className="ugs-stats">
            <div className="ugs-stat">
              <strong>{duplicateSerialList.length}</strong>
              <span>Already existing</span>
            </div>
            <div className="ugs-stat">
              <strong>{generatedNowList.length}</strong>
              <span>Generated now</span>
            </div>
          </div>

          <ul className="nav ugs-tabs">
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link ${activeSerialTab === "duplicate" ? "active" : ""}`}
                onClick={() => setActiveSerialTab("duplicate")}
              >
                Already existing ({duplicateSerialList.length})
              </button>
            </li>
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link ${activeSerialTab === "generated" ? "active" : ""}`}
                onClick={() => setActiveSerialTab("generated")}
              >
                Generated now ({generatedNowList.length})
              </button>
            </li>
          </ul>

          <div className="mb-3">
            <input
              type="text"
              className="form-control"
              placeholder="Search unique serial no..."
              value={
                activeSerialTab === "duplicate"
                  ? duplicateSearchTerm
                  : generatedNowSearchTerm
              }
              onChange={(e) =>
                activeSerialTab === "duplicate"
                  ? setDuplicateSearchTerm(e.target.value)
                  : setGeneratedNowSearchTerm(e.target.value)
              }
            />
          </div>

          <div style={{ maxHeight: "350px", overflowY: "auto" }}>
            <table className="table table-hover table-bordered w-100 ugs-table">
              <thead>
                <tr>
                  <th style={{ width: "60px" }}>#</th>
                  <th>Unique serial no</th>
                  <th>Date created</th>
                </tr>
              </thead>
              <tbody>
                {activeSerialTab === "duplicate"
                  ? renderSerialRows(
                      filteredDuplicate,
                      "No matching serial numbers found",
                    )
                  : renderSerialRows(
                      filteredGenerated,
                      generatedNowList.length === 0
                        ? "Nothing new was generated. The full range already existed."
                        : "No matching serial numbers found",
                    )}
              </tbody>
            </table>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="secondary"
            onClick={() => setDuplicateModalShow(false)}
          >
            Close
          </Button>
        </Modal.Footer>
      </Modal>

      {/* ---------- Paper size ---------- */}
      <Modal
        animation={false}
        show={paperSizeModalShow}
        onHide={() => setPaperSizeModalShow(false)}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title>Choose paper size</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="text-muted text-center mb-2" style={{ fontSize: 13 }}>
            {paperSizeAction === "all"
              ? "Labels for every serial number will be printed."
              : `Labels for ${uniqueSerialNoList.length} selected serial number${uniqueSerialNoList.length === 1 ? "" : "s"} will be printed.`}
          </p>
          <div className="ugs-sizes" role="radiogroup" aria-label="Paper size">
            {PAPER_SIZE_OPTIONS.map((opt) => (
              <button
                type="button"
                key={opt.value}
                role="radio"
                aria-checked={chosenPaperSize === opt.value}
                className={`ugs-size ${chosenPaperSize === opt.value ? "active" : ""}`}
                onClick={() => setChosenPaperSize(opt.value)}
              >
                <strong>{opt.label}</strong>
                <span>{opt.note}</span>
              </button>
            ))}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="secondary"
            onClick={() => setPaperSizeModalShow(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!chosenPaperSize}
            onClick={handleConfirmPaperSizePrint}
          >
            <i className="fa fa-print"></i> Print labels
          </Button>
        </Modal.Footer>
      </Modal>

      <Helmet>
        <title>Generate Unique Serial No </title>
      </Helmet>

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
                    <div>
                      <h4 className="mb-0 font-size-18">Unique Serial No</h4>
                      <span className="ugs-date">{date}</span>
                    </div>

                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">
                          <a href="">Tags</a>
                        </li>
                        <li className="breadcrumb-item active">
                          Unique Serial No
                        </li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Generate ---------- */}
              <div className="row">
                <div className="col-xl-8 col-12">
                  <div className="card ugs-card">
                    <div className="card-header">
                      <div>
                        <h5 className="ugs-title">Generate serial numbers</h5>
                        <p className="ugs-subtitle">
                          Enter the From and To range to create, print or delete.
                          Type a number (1) or a full serial ({numberToSerial(1)}).
                        </p>
                      </div>
                    </div>
                    <div className="card-body">
                      {generateResult && (
                        <div
                          className={`alert ${generateResult.type === "success" ? "alert-success" : "alert-danger"} d-flex align-items-start justify-content-between gap-2 mb-3`}
                          role={generateResult.type === "success" ? "status" : "alert"}
                        >
                          <div>
                            <i
                              className={`fa ${generateResult.type === "success" ? "fa-check-circle" : "fa-exclamation-circle"} me-2`}
                              aria-hidden="true"
                            ></i>
                            {generateResult.text}
                          </div>
                          <button
                            type="button"
                            className="btn-close"
                            aria-label="Close"
                            onClick={() => setGenerateResult(null)}
                          ></button>
                        </div>
                      )}
                      <div className="row">
                        <div className="col-md-6 mb-3">
                          <label className="ugs-label">
                            From unique serial no{" "}
                            <span className="text-danger">*</span>
                          </label>
                          <div className="input-group">
                            <div className="input-group-text">
                              <i className="fa fa-at"></i>
                            </div>
                            <input
                              ref={inputFSNRef}
                              value={fromUnique || ""}
                              onChange={(e) => setFromUnique(e.target.value)}
                              tabIndex="1"
                              type="text"
                              className="form-control"
                              placeholder={`e.g. 1 or ${numberToSerial(1)}`}
                            />
                          </div>
                          {errFromUnique && (
                            <div className="ugs-field-error">
                              {errFromUnique}
                            </div>
                          )}
                        </div>

                        <div className="col-md-6 mb-3">
                          <label className="ugs-label">
                            To unique serial no{" "}
                            <span className="text-danger">*</span>
                          </label>
                          <div className="input-group">
                            <div className="input-group-text">
                              <i className="fa fa-at"></i>
                            </div>
                            <input
                              ref={inputTSNRef}
                              value={toUnique || ""}
                              onChange={(e) => setToUnique(e.target.value)}
                              tabIndex="2"
                              type="text"
                              className="form-control"
                              placeholder={`e.g. 100 or ${numberToSerial(100)}`}
                            />
                          </div>
                          {errToUnique && (
                            <div className="ugs-field-error">{errToUnique}</div>
                          )}
                        </div>
                      </div>

                      {settingsLoaded && formatMissing && (
                        <div className="alert alert-warning mb-3">
                          <i className="fa fa-exclamation-triangle me-2" aria-hidden="true"></i>
                          No serial format has been entered yet. Enter it in <b>Serial format &amp; season</b> below
                          before generating serial numbers.
                        </div>
                      )}

                      {/* CS No / Season URFID range row hidden from users (it confused them).
                          The values are still applied by the server on Generate, and are
                          visible in "Serial format & season". Change false to true to show it again. */}
                      {false && settingsLoaded && !formatMissing && (
                        <div className="row">
                          <div className="col-md-6 mb-3">
                            <label className="ugs-label">CS no (this season)</label>
                            <input
                              type="text"
                              className="form-control"
                              value={serialFormat.CSNo || ""}
                              readOnly
                              disabled
                            />
                          </div>
                          <div className="col-md-6 mb-3">
                            <label className="ugs-label">Season URFID range (from government)</label>
                            <input
                              type="text"
                              className="form-control"
                              value={
                                serialFormat.SeasonTo
                                  ? `${serialFormat.SeasonFrom} to ${serialFormat.SeasonTo}`
                                  : "Not set"
                              }
                              readOnly
                              disabled
                            />
                            {seasonState && !seasonBlocked && (
                              (() => {
                                const f = serialToNumber(fromUnique);
                                const t = serialToNumber(toUnique);
                                const count = f >= 1 && t >= f ? t - f + 1 : 0;
                                return (
                                  <small className={count > seasonState.remaining ? "text-danger" : "text-muted"}>
                                    Next {seasonState.nextText} · {Number(seasonState.remaining).toLocaleString("en-IN")} left
                                    {count > 0 && count <= seasonState.remaining && (
                                      <> · this range uses {seasonState.nextText} to {seasonToText(seasonState.next + count - 1)}</>
                                    )}
                                    {count > seasonState.remaining && (
                                      <> · {count} requested, only {seasonState.remaining} left (serials that already exist are skipped)</>
                                    )}
                                  </small>
                                );
                              })()
                            )}
                          </div>
                        </div>
                      )}

                      {seasonBlocked && (
                        <div className="alert alert-danger mb-3">
                          <i className="fa fa-ban me-2" aria-hidden="true"></i>
                          {seasonBlockedText()}
                          {can("GenerateSerial", "edit") && !formatEditing && (
                            <button type="button" className="btn btn-sm btn-danger ms-2" onClick={startFormatEdit}>
                              Change Season URFID range
                            </button>
                          )}
                        </div>
                      )}

                      <div className="ugs-actions">
                        {can("GenerateSerial", "add") ? (
                          <button
                            onClick={generateSerials}
                            type="button"
                            tabIndex="5"
                            className="btn btn-primary w-md"
                            disabled={formatMissing || seasonBlocked}
                            title={seasonBlocked ? "Change the Season URFID range first" : undefined}
                          >
                            <i className="fas fa-plus-circle me-1"></i> Generate
                            serial numbers
                          </button>
                        ) : null}
                        {can("GenerateSerial", "print") ? (
                          <button
                            onClick={selectSerialNo}
                            type="button"
                            tabIndex="6"
                            className="btn btn-outline-primary w-md"
                          >
                            <i className="fa fa-print me-1"></i> Print this
                            range
                          </button>
                        ) : null}
                        {canDeleteSerial ? (
                          <button
                            onClick={askDeleteRange}
                            type="button"
                            tabIndex="7"
                            className="btn btn-outline-danger w-md"
                          >
                            <i className="fa fa-trash me-1"></i> Delete this
                            range
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                {/* ---------- Serial format + season ---------- */}
                  <div className="card ugs-card">
                    <div className="card-header">
                      <div>
                        <h5 className="ugs-title">Serial format &amp; season</h5>
                        <p className="ugs-subtitle">
                          New serial numbers use this format. Every new serial gets this
                          season's CS No and the next Season URFID.
                        </p>
                      </div>
                      <div className="d-flex gap-2">
                        {settingsLoaded && (
                          <button type="button" className="btn btn-sm btn-light" onClick={toggleHistory}>
                            <i className="fa fa-history me-1"></i> {historyOpen ? "Hide history" : "History"}
                          </button>
                        )}
                        {settingsLoaded && can("GenerateSerial", "edit") && !formatEditing && (
                          <button type="button" className="btn btn-sm btn-outline-primary" onClick={startFormatEdit}>
                            <i className="fa fa-edit me-1"></i> {formatMissing ? "Enter format" : "Change"}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="card-body">
                      {formatResult && (
                        <div
                          className={`alert ${formatResult.type === "success" ? "alert-success" : "alert-danger"} d-flex align-items-start justify-content-between gap-2 mb-3`}
                          role={formatResult.type === "success" ? "status" : "alert"}
                        >
                          <div>{formatResult.text}</div>
                          <button type="button" className="btn-close" aria-label="Close" onClick={() => setFormatResult(null)}></button>
                        </div>
                      )}

                      {!settingsLoaded ? (
                        <div className="text-muted">
                          The serial format can't be loaded from the server, so it can't be entered or
                          changed yet. Until then the old format {numberToSerial(1)} is used.
                          {settingsError && <div className="text-danger small mt-1">{settingsError}</div>}
                          <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={loadLastSerial}>
                            <i className="fa fa-sync me-1"></i> Try again
                          </button>
                        </div>
                      ) : !formatEditing && formatMissing ? (
                        <div className="text-muted">
                          No serial format entered yet.{" "}
                          {can("GenerateSerial", "edit")
                            ? "Click Enter format to set the serial prefix, CS No and Season URFID."
                            : "Ask a user with Edit permission on Generate QR Code to enter it."}
                        </div>
                      ) : !formatEditing ? (
                        <div className="row">
                          <div className="col-md-4 mb-2">
                            <div className="ugs-label">Serial format</div>
                            <b>{numberToSerial(1)}</b>
                            <div className="text-muted small">
                              prefix {serialFormat.SerialPrefix}, {serialFormat.SerialDigits} digits
                              {nextSerialNo ? <><br />next: {numberToSerial(nextSerialNo)}</> : null}
                            </div>
                            {serialFormat.CreatedOn && (
                              <div className="text-muted small">
                                set {formatSerialDate(serialFormat.CreatedOn)}
                                {serialFormat.CreatedBy ? ` by ${serialFormat.CreatedBy}` : ""}
                              </div>
                            )}
                          </div>
                          <div className="col-md-4 mb-2">
                            <div className="ugs-label">CS no</div>
                            <b>{serialFormat.CSNo || "-"}</b>
                          </div>
                          <div className="col-md-4 mb-2">
                            <div className="ugs-label">Season URFID format</div>
                            <b>
                              {serialFormat.SeasonTo
                                ? <>{serialFormat.SeasonFrom}<br />to {serialFormat.SeasonTo}</>
                                : "Not set"}
                            </b>
                            <div className={`small ${seasonBlocked ? "text-danger" : "text-muted"}`}>
                              {seasonBlocked
                                ? "range used up"
                                : seasonState
                                  ? <>next: {seasonState.nextText} · {Number(seasonState.remaining).toLocaleString("en-IN")} left</>
                                  : "-"}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="row">
                            <div className="col-md-4 mb-3">
                              <label className="ugs-label">Serial prefix <span className="text-danger">*</span></label>
                              <input
                                type="text"
                                className="form-control"
                                maxLength={20}
                                value={formatDraft.SerialPrefix}
                                onChange={(e) => setFormatDraft({ ...formatDraft, SerialPrefix: e.target.value.toUpperCase() })}
                                placeholder="Enter serial prefix"
                              />
                            </div>
                            <div className="col-md-2 mb-3">
                              <label className="ugs-label">Digits <span className="text-danger">*</span></label>
                              <input
                                type="number"
                                min={1}
                                max={12}
                                className="form-control"
                                value={formatDraft.SerialDigits}
                                onChange={(e) => setFormatDraft({ ...formatDraft, SerialDigits: e.target.value })}
                              />
                            </div>
                            <div className="col-md-2 mb-3">
                              <label className="ugs-label">Start no</label>
                              <input
                                type="text"
                                inputMode="numeric"
                                className="form-control"
                                value={formatDraft.SerialStartNo}
                                onChange={(e) => setFormatDraft({ ...formatDraft, SerialStartNo: e.target.value.replace(/\D/g, "") })}
                                placeholder="1"
                              />
                            </div>
                            <div className="col-md-4 mb-3">
                              <label className="ugs-label">CS no (same for the whole season) <span className="text-danger">*</span></label>
                              <input
                                type="text"
                                className="form-control"
                                maxLength={100}
                                value={formatDraft.CSNo}
                                onChange={(e) => setFormatDraft({ ...formatDraft, CSNo: e.target.value })}
                                placeholder="Enter CS No"
                              />
                            </div>
                            <div className="col-md-4 mb-3">
                              <label className="ugs-label">Season URFID from <span className="text-danger">*</span></label>
                              <input
                                type="text"
                                className="form-control"
                                maxLength={32}
                                value={formatDraft.SeasonFrom}
                                onChange={(e) => setFormatDraft({ ...formatDraft, SeasonFrom: e.target.value.toUpperCase().trim() })}
                                placeholder="e.g. AP26K000301001"
                              />
                            </div>
                            <div className="col-md-4 mb-3">
                              <label className="ugs-label">Season URFID to <span className="text-danger">*</span></label>
                              <input
                                type="text"
                                className="form-control"
                                maxLength={32}
                                value={formatDraft.SeasonTo}
                                onChange={(e) => setFormatDraft({ ...formatDraft, SeasonTo: e.target.value.toUpperCase().trim() })}
                                placeholder="e.g. AP26K000304500"
                              />
                              {(() => {
                                const info = draftSeasonInfo();
                                if (!info) return null;
                                return info.error ? (
                                  <div className="ugs-field-error">{info.error}</div>
                                ) : (
                                  <small className="text-muted">{info.count.toLocaleString("en-IN")} Season URFIDs in this range</small>
                                );
                              })()}
                            </div>
                            <div className="col-md-4 mb-3">
                              <label className="ugs-label">Preview (first serial)</label>
                              <div className="form-control-plaintext">
                                {String(formatDraft.SerialPrefix || "").toUpperCase()}
                                {String(Number(formatDraft.SerialStartNo) || 1).padStart(Number(formatDraft.SerialDigits) || 1, "0")}
                              </div>
                            </div>
                          </div>
                          <div className="text-muted small mb-3">
                            Enter the Season URFID From and To exactly as given by the government. Each new
                            serial gets the next Season URFID in this range. When the To number is reached,
                            Generate is disabled until a new range is saved. Saving adds a new format record;
                            existing serial numbers are not changed.
                          </div>
                          <div className="ugs-actions">
                            <button type="button" className="btn btn-primary w-md" onClick={saveSerialFormat} disabled={formatSaving}>
                              <i className="fa fa-save me-1"></i> {formatSaving ? "Saving..." : "Save format"}
                            </button>
                            <button type="button" className="btn btn-outline-secondary w-md" onClick={() => setFormatEditing(false)} disabled={formatSaving}>
                              Cancel
                            </button>
                          </div>
                        </>
                      )}

                      {historyOpen && (
                        <div className="mt-3">
                          <div className="ugs-label mb-1">Format history</div>
                          {historyLoading ? (
                            <div className="text-muted small">Loading...</div>
                          ) : !formatHistory || formatHistory.length === 0 ? (
                            <div className="text-muted small">No formats saved yet.</div>
                          ) : (
                            <div className="table-responsive">
                              <table className="table table-sm table-bordered mb-0" style={{ fontSize: 12 }}>
                                <thead>
                                  <tr>
                                    <th>#</th>
                                    <th>Serial format</th>
                                    <th>CS no</th>
                                    <th>Season URFID range</th>
                                    <th>Saved on</th>
                                    <th>Saved by</th>
                                    <th>Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {formatHistory.map((h) => (
                                    <tr key={h.SlNo}>
                                      <td>{h.SlNo}</td>
                                      <td>
                                        {h.SerialPrefix}
                                        {String(h.SerialStartNo || 1).padStart(Number(h.SerialDigits) || 1, "0")}
                                      </td>
                                      <td>{h.CSNo}</td>
                                      <td>
                                        {h.SeasonTo ? `${h.SeasonFrom} to ${h.SeasonTo}` : `${h.SeasonFrom || "-"} (no To)`}
                                      </td>
                                      <td>{h.CreatedOn ? formatSerialDate(h.CreatedOn) : "-"}</td>
                                      <td>{h.CreatedBy || "-"}</td>
                                      <td>
                                        {String(h.IsActive) === "1" ? (
                                          <span className="badge bg-success">In use</span>
                                        ) : (
                                          <span className="badge bg-secondary">Old</span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* ---------- Last generated serial no ---------- */}
                <div className="col-xl-4 col-12">
                  <div className="card ugs-card ugs-last-card">
                    <div className="card-header">
                      <div>
                        <h5 className="ugs-title">Last generated serial no</h5>
                        <p className="ugs-subtitle">
                          New serial numbers can continue from the next one.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-light"
                        onClick={loadLastSerial}
                        disabled={lastSerialLoading}
                        title="Refresh"
                      >
                        <i className={`fa fa-sync${lastSerialLoading ? " fa-spin" : ""}`}></i>
                      </button>
                    </div>
                    <div className="card-body">
                      {lastSerialLoading && !lastSerial ? (
                        <div className="ugs-last-empty">Loading...</div>
                      ) : lastSerialError ? (
                        <div className="ugs-last-empty text-danger">{lastSerialError}</div>
                      ) : settingsLoaded && formatMissing ? (
                        <div className="ugs-last-empty">
                          No serial format entered yet.
                        </div>
                      ) : !lastSerial ? (
                        <div className="ugs-last-empty">
                          No serial numbers generated in this format yet. Start from{" "}
                          <strong>{numberToSerial(settingsLoaded && nextSerialNo >= 1 ? nextSerialNo : 1)}</strong>.
                          {can("GenerateSerial", "add") && (
                            <div>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary mt-2"
                                onClick={() => {
                                  setFromUnique(numberToSerial(settingsLoaded && nextSerialNo >= 1 ? nextSerialNo : 1));
                                  setErrFromUnique("");
                                  if (inputTSNRef.current) inputTSNRef.current.focus();
                                }}
                              >
                                <i className="fa fa-arrow-left me-1"></i> Use as From
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="ugs-last">
                          <div className="ugs-last-qr">
                            <img src={lastSerial.qr} alt={`QR code for ${lastSerial.serial}`} />
                            <span>{lastSerial.serial}</span>
                          </div>
                          <div className="ugs-last-info">
                            <div className="ugs-last-label">Serial no</div>
                            <div className="ugs-last-serial">{lastSerial.serial}</div>
                            {lastSerial.date && (
                              <div className="ugs-last-date">
                                <i className="far fa-calendar-alt me-1"></i>
                                {formatSerialDate(lastSerial.date)}
                              </div>
                            )}
                            {lastSerial.csNo && (
                              <>
                                <div className="ugs-last-label mt-2">CS no</div>
                                <div style={{ fontWeight: 600, wordBreak: "break-all" }}>{lastSerial.csNo}</div>
                              </>
                            )}
                            {lastSerial.seasonURfid && (
                              <>
                                <div className="ugs-last-label mt-2">Season URFID</div>
                                <div style={{ fontWeight: 600, wordBreak: "break-all" }}>{lastSerial.seasonURfid}</div>
                              </>
                            )}
                            {lastSerial.number >= 0 && (
                              <>
                                <div className="ugs-last-label mt-2">Next serial no</div>
                                <div className="ugs-last-next">
                                  {numberToSerial(settingsLoaded && nextSerialNo >= 1 ? nextSerialNo : lastSerial.number + 1)}
                                </div>
                                {can("GenerateSerial", "add") && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary mt-2"
                                    onClick={applyNextSerial}
                                  >
                                    <i className="fa fa-arrow-left me-1"></i> Use as From
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* ---------- Delete confirmation ---------- */}
              <Modal animation={false} show={Boolean(deleteConfirm)} onHide={() => !deleting && setDeleteConfirm(null)} centered>
                <Modal.Header closeButton={!deleting}>
                  <Modal.Title style={{ fontSize: 17 }}>
                    <i className="fa fa-trash text-danger me-2"></i> Delete serial numbers
                  </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                  {deleteConfirm && deleteConfirm.mode === "single" && (
                    <>Delete <b>{deleteConfirm.serials[0]}</b>?</>
                  )}
                  {deleteConfirm && deleteConfirm.mode === "range" && (
                    <>
                      Delete all serial numbers from <b>{deleteConfirm.fromSerial}</b> to{" "}
                      <b>{deleteConfirm.toSerial}</b> ({deleteConfirm.count} numbers)?
                    </>
                  )}
                  <div className="text-muted small mt-2">
                    Serial numbers already used on an RFID tag are not deleted. This cannot be undone.
                  </div>
                </Modal.Body>
                <Modal.Footer>
                  <Button variant="danger" onClick={confirmDelete} disabled={deleting}>
                    <i className="fa fa-trash me-1"></i> {deleting ? "Deleting..." : "Delete"}
                  </Button>
                  <Button variant="secondary" onClick={() => setDeleteConfirm(null)} disabled={deleting}>
                    Cancel
                  </Button>
                </Modal.Footer>
              </Modal>

              {/* ---------- Serial list ---------- */}
              <div className="row">
                <div className="col-12">
                  <div className="card ugs-card">
                    <div className="card-header">
                      <div>
                        <h5 className="ugs-title">
                          Generated serial numbers
                          {uniqueSerialNoList.length > 0 && (
                            <span className="ugs-count">
                              {uniqueSerialNoList.length} selected
                            </span>
                          )}
                        </h5>
                        <p className="ugs-subtitle">
                          Tick a QR code to select it for printing.
                        </p>
                      </div>
                      {can("GenerateSerial", "print") ? (
                        <div className="d-flex flex-wrap gap-2 align-items-center">
                          <button
                            onClick={() => openPaperSizeModal("single")}
                            className="btn btn-primary waves-effect waves-light"
                          >
                            <i className="fa fa-print me-1"></i> Print
                            selected
                          </button>
                          <button
                            onClick={() => openPaperSizeModal("all")}
                            className="btn btn-outline-primary waves-effect waves-light"
                          >
                            <i className="fa fa-print me-1"></i> Print all
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <div className="card-body">
                      <table
                        ref={tableElRef}
                        id="datatable"
                        className="table table-hover table-bordered dt-responsive nowrap w-100 ugs-table"
                      >
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>QR code</th>
                            <th>Unique serial no</th>
                            <th>CS no</th>
                            <th>Season URFID</th>
                            <th>Date created</th>
                            {canDeleteSerial && <th className="text-center">Action</th>}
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
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default OEMTagsGenerateSerial;
