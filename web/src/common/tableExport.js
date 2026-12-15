// Export Excel / Export PDF / Print on every data table of the app.
//
// Works for every DataTable by itself (DataTables "init.dt" event), so the pages need
// no change. The buttons are put above the table, next to "Show entries" / Search.
// - ALL rows that match the current search / filters are exported, not only the page
//   on screen (fetched from the server in parts of 1000, at most MAX_ROWS).
// - Only the columns shown on screen; Action / Select / button columns are left out.
// - Permissions: the Export and Print switches of the page's row (Profiles > Permissions).
//   SuperAdmin always. A table can opt out with  <table data-no-export>.
// - Tables inside pop-up windows (modals) get no buttons.
import $ from "jquery";
import { can, isSuperAdmin } from "./permissions.js";
import { notify } from "./notify.js";

const PAGE = 1000; // rows per request while exporting
const MAX_ROWS = 50000; // safety limit

// page address -> permission row (same keys as the routes in index.js)
const PAGE_MODULE = {
  "/oemricemills": "RiceMills",
  "/tcsricemills": "RiceMills",
  "/oemfci": "FCI",
  "/tcsfci": "FCI",
  "/oemmlstore": "MLStore",
  "/tcsmls": "MLStore",
  "/oemrationshop": "RationShop",
  "/tcsfps": "RationShop",
  "/oemdepartments": "Department",
  "/oementitylogins": "__superadmin",
  "/oemtcsrmgodown": "CMRTransactions",
  "/oemgenerateserial": "GenerateSerial",
  "/oemtagsassigndept": "AssignDept",
  "/oemtagsassignricemill": "AssignRiceMill",
  "/oemtagsassignfci": "BufferGodown",
  "/oemtagsassignmls": "MLSPoint",
  "/oemtagsassignrs": "FairPriceShop",
  "/oemtagshistory": "TagsHistory",
  "/oempendinguans": "PendingUAN",
  "/oemdamagedtags": "DamagedTags",
  "/oemtagsdata": "TagsData",
  "/oemtagboxes": "TagBoxes",
  "/TagCycleReports": "Reports",
};
// pages that already have their own print / export of this table
const SKIP_PAGES = [];

// pages whose export can be grouped: the first column title found in the list is used.
// sum = columns that are added up per group, count = columns counted per value (e.g. Status)
const GROUP_BY = {
  "/oempendinguans": {
    columns: ["Fair Price Shop ID", "Godown", "Rice Mill"],
    sum: ["Total", "Bags"],
    count: "Status",
    itemName: "UAN",
  },
};
const groupConfig = () => GROUP_BY[window.location.pathname.replace(/\/+$/, "")] || null;

const rights = () => {
  const path = window.location.pathname.replace(/\/+$/, "");
  if (SKIP_PAGES.includes(path)) return { exp: false, print: false };
  if (isSuperAdmin()) return { exp: true, print: true };
  const mod = PAGE_MODULE[path];
  if (!mod || mod === "__superadmin") return { exp: false, print: false };
  return { exp: can(mod, "export"), print: can(mod, "print") };
};

// clear names for the export title / file name (the browser tab titles say "TCS ...")
const PAGE_TITLE = {
  "/tcsricemills": "Rice Mills",
  "/tcsfci": "Buffer Godowns",
  "/tcsmls": "MLS Points",
  "/tcsfps": "Fair Price Shops",
  "/oemtcsrmgodown": "CMR Transactions",
};
const pageTitle = () => {
  const path = window.location.pathname.replace(/\/+$/, "");
  if (PAGE_TITLE[path]) return PAGE_TITLE[path];
  const t = String(document.title || "")
    .split("|")[0]
    .replace(/\bTCS\b/gi, "") // never "TCS" in an export
    .replace(/\s+/g, " ")
    .trim();
  return t || "Report";
};
const fileName = (ext) => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  return `${pageTitle().replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_") || "Report"}_${stamp}.${ext}`;
};

// HTML of a cell -> plain text ("<span class=badge>Enabled</span>" -> "Enabled")
const textOf = (v) => {
  if (v === null || v === undefined) return "";
  if (typeof v !== "string") return String(v);
  if (!/[<&]/.test(v)) return v.trim();
  const el = document.createElement("div");
  el.innerHTML = v;
  // keep button text (e.g. the Total Tags number is a button); drop form controls
  el.querySelectorAll("input, select, script, style").forEach((n) => n.remove());
  // parts shown as separate lines / blocks (e.g. <strong>204201401</strong><small>Mill name</small>)
  // become "204201401 - Mill name" instead of "204201401Mill name"
  const read = (node) => {
    if (node.nodeType === 3) return node.nodeValue;
    if (node.nodeType !== 1) return "";
    if (node.tagName === "BR") return " - ";
    const kids = [...node.childNodes];
    const loose = kids.some((k) => k.nodeType === 3 && k.nodeValue.trim());
    const parts = kids.map(read).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
    return loose ? parts.join(" ") : parts.join(" - ");
  };
  return read(el).replace(/\s+/g, " ").replace(/(\s-\s)+/g, " - ").replace(/^\s*-\s*|\s*-\s*$/g, "").trim();
};

// "QR code" = image + tick box (Generate QR Code); its serial is in the next column
const SKIP_TITLES = /^(action|actions|select|#\s*select|edit|delete|view|options|qr\s*code)$/i;

// the columns to export: shown, with a title, not Action / Select
const exportColumns = (dt) => {
  const settings = dt.settings()[0];
  const cols = [];
  settings.aoColumns.forEach((col, i) => {
    if (!dt.column(i).visible()) return;
    const title = $(dt.column(i).header()).text().replace(/\s+/g, " ").trim();
    if (!title || SKIP_TITLES.test(title)) return;
    cols.push({ index: i, title, col });
  });
  return cols;
};

// one request for rows [start, start+length) with the table's own search / filters
const fetchPart = (dt, start, length) =>
  new Promise((resolve, reject) => {
    const settings = dt.settings()[0];
    const ajax = settings.ajax;
    // pages whose ajax.data returns JSON.stringify(d): DataTables keeps that
    // text as the last request, so read it back into an object first
    let last = dt.ajax.params() || {};
    if (typeof last === "string") {
      try {
        last = JSON.parse(last);
      } catch (e) {
        last = {};
      }
    }
    const params = $.extend(true, {}, last, { start, length, draw: Date.now() % 1e6 });
    const pick = (json) => {
      let rows;
      if (ajax && typeof ajax === "object" && typeof ajax.dataSrc === "function") rows = ajax.dataSrc(json);
      else if (ajax && typeof ajax === "object" && typeof ajax.dataSrc === "string" && ajax.dataSrc) rows = json[ajax.dataSrc];
      else rows = json && json.data;
      const total = Number(json && (json.recordsFiltered ?? json.recordsTotal));
      resolve({ rows: Array.isArray(rows) ? rows : [], total: Number.isFinite(total) ? total : null });
    };

    if (typeof ajax === "function") {
      // pages that load with their own function (axios): same call, other start / length
      try {
        ajax.call(settings.oInstance, params, pick, settings);
      } catch (e) {
        reject(e);
      }
      return;
    }
    if (!ajax) {
      // table filled in the browser: everything is already here
      resolve({ rows: dt.rows({ search: "applied" }).data().toArray(), total: null, all: true });
      return;
    }
    const opts = typeof ajax === "string" ? { url: ajax } : ajax;
    let data = params;
    if (typeof opts.data === "function") {
      const d = $.extend(true, {}, params);
      const r = opts.data(d, settings);
      data = r === undefined ? d : r;
    } else if (opts.data && typeof opts.data === "object") {
      data = $.extend(true, {}, params, opts.data);
    }
    $.ajax({
      url: typeof opts.url === "function" ? opts.url() : opts.url,
      type: opts.type || opts.method || "GET",
      data,
      contentType: opts.contentType,
      headers: opts.headers,
      dataType: "json",
    })
      .done(pick)
      .fail((xhr) => reject(new Error((xhr && xhr.responseJSON && xhr.responseJSON.message) || "Unable to read the data")));
  });

// all matching rows, as text, in the export columns
const collect = async (dt) => {
  const cols = exportColumns(dt);
  const settings = dt.settings()[0];
  let raw = [];
  if (settings.oFeatures.bServerSide) {
    let total = null;
    while (raw.length < MAX_ROWS) {
      const { rows, total: t } = await fetchPart(dt, raw.length, PAGE);
      if (t !== null) total = t;
      raw = raw.concat(rows);
      if (!rows.length || (total !== null && raw.length >= total)) break;
    }
    if (total !== null && total > raw.length) {
      notify.warning(`Only the first ${raw.length} of ${total} rows were exported.`);
    }
  } else {
    raw = dt.rows({ search: "applied", order: "applied" }).data().toArray();
  }

  const serial = new Set(cols.filter((c) => /^(#|s\.?\s*no\.?|sl\.?\s*no\.?|sino)$/i.test(c.title)).map((c) => c.index));
  const body = raw.map((row, r) =>
    cols.map(({ index, col }) => {
      const meta = { row: r, col: index, settings };
      let v;
      try {
        v = typeof col.fnGetData === "function" ? col.fnGetData(row, "display", meta) : row[index];
      } catch (e) {
        v = "";
      }
      if ((v === null || v === undefined || v === "") && col.sDefaultContent) v = col.sDefaultContent;
      // "#" / Sl No columns usually count from the page start: number them again
      if (serial.has(index)) v = r + 1;
      return textOf(v);
    }),
  );

  // leave out columns that are empty in every row (icon-only buttons)
  const keep = cols.map((_, c) => body.some((row) => row[c] !== ""));
  return {
    head: cols.filter((_, c) => keep[c]).map((c) => c.title),
    body: body.map((row) => row.filter((_, c) => keep[c])),
    search: (dt.ajax.params && dt.ajax.params() && dt.ajax.params().search && dt.ajax.params().search.value) || dt.search() || "",
  };
};

// group the rows by one column -> { by, head (without that column), groups: [{ name, rows, info }] }
const groupRows = (data, cfg) => {
  if (!cfg) return null;
  const gi = data.head.findIndex((h) => cfg.columns.some((c) => c.toLowerCase() === h.toLowerCase()));
  if (gi < 0) return null;
  const head = data.head.filter((_, i) => i !== gi);
  const sumIdx = head.map((h, i) => (cfg.sum || []).some((s) => s.toLowerCase() === h.toLowerCase()) ? i : -1).filter((i) => i >= 0);
  const countIdx = cfg.count ? head.findIndex((h) => h.toLowerCase() === cfg.count.toLowerCase()) : -1;
  const map = new Map();
  data.body.forEach((row) => {
    const name = row[gi] || "(none)";
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(row.filter((_, i) => i !== gi));
  });
  // Sl No counts again from 1 inside each group
  const slIdx = head.findIndex((h) => /^(#|s\.?\s*no\.?|sl\.?\s*no\.?|sino)$/i.test(h));
  if (slIdx >= 0) map.forEach((rows) => rows.forEach((r, n) => { r[slIdx] = String(n + 1); }));
  const item = cfg.itemName || "row";
  const groups = [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, rows]) => {
      const parts = [`${rows.length} ${item}${rows.length === 1 ? "" : "s"}`];
      if (countIdx >= 0) {
        const counts = {};
        rows.forEach((r) => { const v = r[countIdx] || "-"; counts[v] = (counts[v] || 0) + 1; });
        parts.push(Object.entries(counts).map(([v, n]) => `${v}: ${n}`).join(", "));
      }
      sumIdx.forEach((i) => {
        const total = rows.reduce((s, r) => s + (Number(String(r[i]).replace(/,/g, "")) || 0), 0);
        parts.push(`${head[i]}: ${total.toLocaleString("en-IN")}`);
      });
      return { name, rows, info: parts.join("   |   ") };
    });
  return { by: data.head[gi], head, groups };
};

const subtitle = (search, count) => {
  const parts = [`${count} row(s)`, `Exported on ${new Date().toLocaleString("en-IN")}`];
  if (search) parts.splice(1, 0, `Search: ${search}`);
  return parts.join("   |   ");
};

// libraries are loaded only when a button is clicked. Old-style (CommonJS) packages
// come back as { default: ... }, newer ones as named exports: accept both.
const pickExport = (mod, name) => {
  if (!mod) return undefined;
  if (name && typeof mod[name] === "function") return mod[name];
  const d = mod.default;
  if (name && d && typeof d[name] === "function") return d[name];
  if (typeof d === "function") return d;
  if (d && typeof d.default === "function") return d.default;
  return typeof mod === "function" ? mod : d;
};

const saveBlob = (saveAs, blob, name) => {
  if (typeof saveAs === "function") return saveAs(blob, name);
  // fallback: plain download link
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
};

const toExcel = async (data) => {
  const { head, body, search, grouped } = data;
  const [excelMod, saverMod] = await Promise.all([import("exceljs"), import("file-saver")]);
  const ExcelJS = excelMod.Workbook ? excelMod : excelMod.default || excelMod;
  const saveAs = pickExport(saverMod, "saveAs");
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const headStyle = (row) =>
    row.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF192F59" } };
      c.border = { bottom: { style: "thin" } };
    });
  const widths = (ws, cols, rows) =>
    cols.forEach((t, i) => {
      const w = Math.max(String(t).length, ...rows.slice(0, 500).map((r) => String(r[i] || "").length));
      ws.getColumn(i + 1).width = Math.min(Math.max(w + 2, 8), 50);
    });

  if (grouped) {
    // ONE sheet: summary (one line per group) at the top, then the rows under each group
    const ws = wb.addWorksheet((pageTitle().slice(0, 31) || "Report"));
    const span = Math.max(grouped.head.length, 2);
    const section = (text) => {
      const r = ws.addRow([text]);
      ws.mergeCells(r.number, 1, r.number, span);
      r.getCell(1).font = { bold: true, size: 12, color: { argb: "FF0B2A5B" } };
      r.getCell(1).border = { bottom: { style: "medium", color: { argb: "FF192F59" } } };
    };
    ws.addRow([`${pageTitle()} - grouped by ${grouped.by}`]).font = { bold: true, size: 14 };
    ws.addRow([`${subtitle(search, body.length)}   |   ${grouped.groups.length} group(s)`]).font = { italic: true, size: 10, color: { argb: "FF555555" } };
    ws.addRow([]);

    // 1. summary
    section("Summary");
    const sh = ws.addRow([grouped.by, "Details"]);
    ws.mergeCells(sh.number, 2, sh.number, span);
    headStyle(sh);
    grouped.groups.forEach((g, n) => {
      const r = ws.addRow([g.name, g.info]);
      ws.mergeCells(r.number, 2, r.number, span);
      if (n % 2) r.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F8FE" } }; });
    });
    ws.addRow([]);
    ws.addRow([]);

    // 2. details per group
    section("Details");
    headStyle(ws.addRow(grouped.head));
    const all = [];
    grouped.groups.forEach((g) => {
      const gr = ws.addRow([`${g.name}   (${g.info})`]);
      ws.mergeCells(gr.number, 1, gr.number, span);
      gr.getCell(1).font = { bold: true, color: { argb: "FF0B2A5B" } };
      gr.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBE6FB" } };
      g.rows.forEach((r) => { ws.addRow(r); all.push(r); });
    });
    // widths: details columns; the first column also fits the group names of the summary
    widths(ws, grouped.head, all);
    const nameW = Math.max(String(grouped.by).length, ...grouped.groups.map((g) => String(g.name).length));
    ws.getColumn(1).width = Math.min(Math.max(ws.getColumn(1).width || 8, nameW + 2), 45);
  } else {
    const ws = wb.addWorksheet(pageTitle().slice(0, 31) || "Report");
    ws.addRow([pageTitle()]).font = { bold: true, size: 14 };
    ws.addRow([subtitle(search, body.length)]).font = { italic: true, size: 10, color: { argb: "FF555555" } };
    ws.addRow([]);
    headStyle(ws.addRow(head));
    body.forEach((r) => ws.addRow(r));
    widths(ws, head, body);
    ws.views = [{ state: "frozen", ySplit: 4 }];
  }
  const buffer = await wb.xlsx.writeBuffer();
  saveBlob(saveAs, new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fileName("xlsx"));
};

const toPdf = async (data) => {
  const { search, grouped } = data;
  // grouped: one dark-blue band per group, then its rows
  const head = grouped ? grouped.head : data.head;
  const body = grouped
    ? grouped.groups.flatMap((g) => [
        [{ content: `${g.name}   (${g.info})`, colSpan: Math.max(head.length, 1),
          styles: { fillColor: [219, 230, 251], textColor: [11, 42, 91], fontStyle: "bold" } }],
        ...g.rows,
      ])
    : data.body;
  const titleText = grouped ? `${pageTitle()} - grouped by ${grouped.by}` : pageTitle();
  const [pdfMod, atMod] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const jsPDF = pickExport(pdfMod, "jsPDF");
  const autoTable = pickExport(atMod, "autoTable");
  if (typeof jsPDF !== "function" || typeof autoTable !== "function") throw new Error("PDF library could not be loaded");
  const doc = new jsPDF({ orientation: head.length > 5 ? "landscape" : "portrait", unit: "mm", format: "a4" });
  doc.setFontSize(14);
  doc.text(titleText, 14, 14);
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(subtitle(search, data.body.length) + (grouped ? `   |   ${grouped.groups.length} group(s)` : ""), 14, 20);
  autoTable(doc, {
    head: [head],
    body,
    startY: 25,
    styles: { fontSize: head.length > 9 ? 7 : 8, cellPadding: 1.5, overflow: "linebreak" },
    headStyles: { fillColor: [25, 47, 89] },
    alternateRowStyles: { fillColor: [245, 248, 254] },
    margin: { left: 10, right: 10 },
    didDrawPage: (d) => {
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Page ${doc.internal.getNumberOfPages()}`, d.settings.margin.left, doc.internal.pageSize.getHeight() - 6);
    },
  });
  doc.save(fileName("pdf"));
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const toPrint = (data) => {
  const { search, grouped } = data;
  const head = grouped ? grouped.head : data.head;
  const titleText = grouped ? `${pageTitle()} - grouped by ${grouped.by}` : pageTitle();
  const rowsHtml = grouped
    ? grouped.groups
        .map(
          (g) =>
            `<tr class="grp"><td colspan="${Math.max(head.length, 1)}"><b>${esc(g.name)}</b>&nbsp;&nbsp;<span>${esc(g.info)}</span></td></tr>` +
            g.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join(""),
        )
        .join("")
    : data.body.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(titleText)}</title>
<style>
  body{font-family:Arial,sans-serif;margin:16px;color:#111}
  h2{margin:0 0 4px;font-size:18px} .sub{font-size:11px;color:#555;margin-bottom:10px}
  table{border-collapse:collapse;width:100%;font-size:11px}
  th{background:#192f59;color:#fff;text-align:left;padding:5px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  td{border:1px solid #ccd;padding:4px} tr:nth-child(even) td{background:#f5f8fe;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  tr.grp td{background:#dbe6fb !important;color:#0b2a5b;border-top:2px solid #192f59;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  tr.grp span{font-size:10.5px;color:#334}
  @page{size:${head.length > 5 ? "landscape" : "portrait"};margin:10mm}
</style></head><body>
<h2>${esc(titleText)}</h2><div class="sub">${esc(subtitle(search, data.body.length) + (grouped ? `   |   ${grouped.groups.length} group(s)` : ""))}</div>
<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
<tbody>${rowsHtml}</tbody></table>
</body></html>`;
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const d = frame.contentWindow.document;
  d.open();
  d.write(html);
  d.close();
  setTimeout(() => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 1500);
  }, 300);
};

const STYLE = `
  .rm-dt-export { display:flex; justify-content:flex-end; gap:6px; flex-wrap:wrap; margin:0 0 8px; }
  .rm-dt-export.in-host { margin:0; }
  .dataTables_wrapper .dataTables_filter.rm-dt-has-export { display:flex !important; align-items:center; justify-content:flex-end;
    flex-wrap:wrap; gap:8px 12px; float:right; text-align:right; }
  .dataTables_wrapper .dataTables_filter.rm-dt-has-export label { margin:0; display:inline-flex; align-items:center; gap:6px; white-space:nowrap; }
  .rm-dt-export.in-filter { margin:0; display:inline-flex; }
  .rm-dt-export.in-filter .btn { height:31px; }
  @media (max-width: 767px) {
    .dataTables_wrapper .dataTables_filter.rm-dt-has-export { float:none; justify-content:flex-start; margin-bottom:8px; }
  }
  .rm-dt-export .btn { font-size:12.5px; padding:4px 10px; display:inline-flex; align-items:center; gap:5px; }
  .rm-dt-export .rm-dt-group { display:inline-flex; align-items:center; gap:6px; margin:0 6px 0 0; font-size:12.5px;
    font-weight:600; color:#0b2a5b; cursor:pointer; border:1px solid #c5d5f3; border-radius:6px; padding:3px 10px; background:#f0f5ff; }
  .rm-dt-export .rm-dt-group input { width:15px; height:15px; accent-color:#1d4ed8; cursor:pointer; }
`;

const addToolbar = (settings) => {
  if (!$.fn.dataTable || !settings.nTable) return;
  const table = settings.nTable;
  if (!table || table.hasAttribute("data-no-export")) return;
  if ($(table).closest(".modal").length) return; // pop-up tables
  const { exp, print } = rights();
  if (!exp && !print) return;
  const wrapper = $(settings.nTableWrapper);
  if (!wrapper.length || wrapper.children(".rm-dt-export").length) return;

  if (!document.getElementById("rm-dt-export-style")) {
    const s = document.createElement("style");
    s.id = "rm-dt-export-style";
    s.textContent = STYLE;
    document.head.appendChild(s);
  }

  const bar = $('<div class="rm-dt-export"></div>');
  const btn = (cls, icon, label, run) =>
    $(`<button type="button" class="btn ${cls}"><i class="fa ${icon}"></i><span>${label}</span></button>`).on("click", async function () {
      const b = $(this);
      const all = bar.find("button");
      const old = b.find("span").text();
      all.prop("disabled", true);
      b.find("span").text("Preparing...");
      try {
        const dt = new $.fn.dataTable.Api(settings);
        const data = await collect(dt);
        // grouped export when the page allows it and "Group by" is ticked
        const cfg = groupConfig();
        data.grouped = cfg && bar.find(".rm-dt-group input").prop("checked") ? groupRows(data, cfg) : null;
        if (!data.body.length) {
          notify.warning("There are no rows to export.");
        } else {
          await run(data);
        }
      } catch (e) {
        notify.error((e && e.message) || "Export failed. Please try again.");
      } finally {
        b.find("span").text(old);
        all.prop("disabled", false);
      }
    });

  const cfg = groupConfig();
  if (cfg) {
    // name of the column used on this table (e.g. Rice Mill / Godown / Fair Price Shop ID)
    const titles = exportColumns(new $.fn.dataTable.Api(settings)).map((c) => c.title.toLowerCase());
    const by = cfg.columns.find((c) => titles.includes(c.toLowerCase()));
    if (by) {
      bar.append(
        $(`<label class="rm-dt-group" title="Export the rows grouped, with a count / total per group">
             <input type="checkbox" checked> Group by ${$("<span>").text(by).html()}
           </label>`),
      );
    }
  }
  if (exp) {
    bar.append(btn("btn-outline-success", "fa-file-excel", "Excel", toExcel));
    bar.append(btn("btn-outline-danger", "fa-file-pdf", "PDF", toPdf));
  }
  if (print) bar.append(btn("btn-outline-primary", "fa-print", "Print", toPrint));

  // a page can choose where the buttons go: an empty <div class="rm-dt-export-host">
  // in the same card (e.g. on the filter row); otherwise they sit above the table
  // otherwise on the table's own top row, just left of "Search:"
  // (Show entries ........ Excel PDF Print  Search [   ])
  const host = $(table).closest(".card-body").find(".rm-dt-export-host").first();
  const filter = wrapper.children(".dataTables_filter").add(wrapper.find(".dataTables_filter").first()).first();
  if (host.length) {
    host.children(".rm-dt-export").remove();
    host.append(bar.addClass("in-host"));
  } else if (filter.length && filter.css("display") !== "none") {
    filter.addClass("rm-dt-has-export").prepend(bar.addClass("in-filter"));
  } else {
    wrapper.prepend(bar);
  }
};

let installed = false;
export function installTableExport() {
  if (installed) return;
  installed = true;
  const onInit = (e, settings) => {
    if (e.namespace !== "dt" || !settings) return;
    try {
      addToolbar(settings);
    } catch (err) {
      // never break the table
    }
  };
  $(document).on("init.dt", onInit);
  // the template scripts may load a second copy of jQuery
  if (window.jQuery && window.jQuery !== $) window.jQuery(document).on("init.dt", onInit);
}
