// "Total Tags" column for the Rice Mill / Godown / MLS Point / FPS tables,
// plus the modal that lists the tags of one entity.
//
// Backend: tagsDatasRoutes/getEntityTagCounts and tagsDatasRoutes/getEntityTags.
// A row is matched on pcc_code (tagsdata stores the pcc_code in RiceMillID / FCIID / MSID / RationShopID).

import React, { useState, useEffect, useCallback } from "react";
import $ from "jquery";
import axios from "axios";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

const apiBase = () => `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}`;

const escapeHtml = (value) =>
    String(value === undefined || value === null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const idsOfRow = (row, idField = "pcc_code") => {
    const v = row[idField];
    const code = String(v === undefined || v === null ? "" : v).trim();
    return code ? [code] : [];
};

const BTN_STYLE =
    "display:inline-flex;align-items:center;gap:6px;min-width:70px;justify-content:center;padding:4px 12px;" +
    "border-radius:20px;border:1px solid #1d4ed8;background:#eef3ff;color:#1d4ed8;font-size:12px;font-weight:700;cursor:pointer;";

// DataTables column definition. The count starts as "…" and is filled in by loadTagCounts.
// idField / nameField = the row fields with the entity's code and name
// (rice mill / godown / MLS / FPS: pcc_code + pcc_name; departments: DeptID + DeptName).
export const tagCountColumn = ({ idField = "pcc_code", nameField = "pcc_name" } = {}) => ({
    data: idField,
    title: "Total Tags",
    orderable: false,
    searchable: false,
    className: "text-center",
    render: function (data, type, row) {
        if (type !== "display") return "";
        const ids = idsOfRow(row, idField).join(",");
        return `<button type="button" class="rm-tagcount-btn" style="${BTN_STYLE}"
                    data-ids="${escapeHtml(ids)}" data-name="${escapeHtml(row[nameField])}" data-code="${escapeHtml(row[idField])}"
                    title="View tags">
                    <i class="fa fa-tags"></i> <span class="rm-tagcount-val">…</span>
                </button>`;
    },
});

// Fetch counts for the buttons on the current page and write them into the buttons.
// The ids are read from the buttons themselves, so any id field works.
export const loadTagCounts = async (entityType, tableEl) => {
    const $buttons = $(tableEl).find(".rm-tagcount-btn");
    const ids = [...new Set(
        $buttons.map(function () { return String($(this).attr("data-ids") || "").split(","); }).get().filter(Boolean),
    )];
    if (ids.length === 0) return;
    try {
        const response = await axios.post(`${apiBase()}/tagsDatasRoutes/getEntityTagCounts`, { entityType, ids });
        const counts = response.data?.data || {};
        $buttons.each(function () {
            const rowIds = String($(this).attr("data-ids") || "").split(",").filter(Boolean);
            const total = rowIds.reduce((s, id) => s + (Number(counts[id]) || 0), 0);
            $(this).find(".rm-tagcount-val").text(total.toLocaleString("en-IN"));
        });
    } catch (error) {
        console.error("loadTagCounts", error);
        $buttons.find(".rm-tagcount-val").text("-");
    }
};

// Wire the column to a DataTable: load counts after every draw, open the modal on click.
// Returns a cleanup function.
export const attachTagCounts = (entityType, $table, tableEl, onOpen) => {
    const onDraw = () => loadTagCounts(entityType, tableEl);
    const onClick = function () {
        onOpen({
            ids: String($(this).attr("data-ids") || ""),
            name: $(this).attr("data-name") || "",
            code: $(this).attr("data-code") || "",
        });
    };
    $table.on("draw", onDraw);
    // delegated on document so buttons moved into responsive child rows still work
    $(document).on("click", `#${tableEl.id} .rm-tagcount-btn, .dtr-details .rm-tagcount-btn`, onClick);
    return () => {
        $table.off("draw", onDraw);
        $(document).off("click", `#${tableEl.id} .rm-tagcount-btn, .dtr-details .rm-tagcount-btn`, onClick);
    };
};

const PAGE_SIZE = 10;

// Assignment date column per module: each module shows only its own tagsdata date
const DATE_COLUMN_BY_TYPE = {
    dept: { key: "DateAssignedDEPT", label: "Date Assigned Dept" },
    ricemill: { key: "DateAssignedRM", label: "Date Assigned RM" },
    godown: { key: "DateAssignedFCI", label: "Date Assigned FCI" },
    mls: { key: "DateAssignedMLS", label: "Date Assigned MLS" },
    fps: { key: "DateAssignedRS", label: "Date Assigned RS" },
};

const fmtDate = (value) => {
    if (value === undefined || value === null || value === "") return "-";
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleString("en-IN", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true,
    });
};


const EMPTY_SUMMARY = { totalTags: null, activeTags: null, inactiveTags: null };

const SUMMARY_CARDS = [
    { key: "totalTags", label: "Total Tags", icon: "fa-tags", color: "#1d4ed8", soft: "#e8efff" },
    { key: "activeTags", label: "Active Tags", icon: "fa-check-circle", color: "#15803d", soft: "#e7f6ec" },
    { key: "inactiveTags", label: "Inactive Tags", icon: "fa-times-circle", color: "#b91c1c", soft: "#fdecec" },
];

// Modal listing the tags of one entity: Sl No, Box ID, Unique Serial No, RFID, Date Assigned RM/FCI/MLS/RS, Status
// canExport -> Export PDF / Export Excel buttons; canPrint -> Print button (pass the page's permissions)
export function EntityTagsModal({ entityType, entityLabel, entity, onClose, canExport = false, canPrint = false }) {
    // only this module's date column (modal table, Print, PDF and Excel)
    const DATE_COLUMNS = DATE_COLUMN_BY_TYPE[entityType] ? [DATE_COLUMN_BY_TYPE[entityType]] : [];
    const dateCells = (r) => DATE_COLUMNS.map((c) => fmtDate(r[c.key]));
    const HEADERS = ["Sl No", "Box ID", "Unique Serial No", "RFID", ...DATE_COLUMNS.map((c) => c.label), "Status"];
    const COL_COUNT = HEADERS.length;
    const STATUS_INDEX = COL_COUNT - 1;

    const [rows, setRows] = useState([]);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [search, setSearch] = useState("");
    const [query, setQuery] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    // whole-entity counts for the cards (not affected by search or paging)
    const [summary, setSummary] = useState(EMPTY_SUMMARY);

    useEffect(() => {
        setPage(1);
        setSearch("");
        setQuery("");
        setSummary(EMPTY_SUMMARY);
    }, [entity]);

    const load = useCallback(async () => {
        if (!entity || !entity.ids) return;
        setLoading(true);
        setError("");
        try {
            const response = await axios.get(`${apiBase()}/tagsDatasRoutes/getEntityTags/${entityType}`, {
                params: { ids: entity.ids, page, limit: PAGE_SIZE, search: query },
            });
            setRows(response.data?.data || []);
            setTotal(response.data?.pagination?.totalRecords || 0);
            if (response.data?.summary) setSummary(response.data.summary);
        } catch (e) {
            setRows([]);
            setTotal(0);
            setError(e.response?.data?.message || e.message || "Unable to load tags");
        } finally {
            setLoading(false);
        }
    }, [entityType, entity, page, query]);

    useEffect(() => { load(); }, [load]);

    // ----- Export PDF: every tag of this entity (matching the current search), not just this page -----
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState("");

    // all tags of this entity that match the current search, plus the card counts
    const fetchAllTags = async () => {
        const EXPORT_PAGE = 100; // the API returns at most 100 rows per request
        let all = [];
        let pageNo = 1;
        let totalRecords = 0;
        let cards = summary;
        do {
            const response = await axios.get(`${apiBase()}/tagsDatasRoutes/getEntityTags/${entityType}`, {
                params: { ids: entity.ids, page: pageNo, limit: EXPORT_PAGE, search: query },
            });
            const rowsPage = response.data?.data || [];
            totalRecords = response.data?.pagination?.totalRecords || 0;
            if (response.data?.summary) cards = response.data.summary;
            all = all.concat(rowsPage);
            if (rowsPage.length === 0) break;
            pageNo += 1;
        } while (all.length < totalRecords);
        return { all, cards };
    };

    const nowText = () =>
        new Date().toLocaleString("en-IN", {
            day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true,
        });

    const [printing, setPrinting] = useState(false);

    const printTags = async () => {
        if (!entity || !entity.ids) return;
        setPrinting(true);
        setExportError("");
        try {
            const { all, cards } = await fetchAllTags();
            const fmtNum = (n) => (n === null || n === undefined ? "-" : Number(n).toLocaleString("en-IN"));
            const title = `${entityLabel} Tags`;
            const sub = `${entity.name || ""}${entity.code ? ` (${entity.code})` : ""}`;

            const rowsHtml = all.length
                ? all.map((r, i) => {
                    const active = String(r.Status) === "1";
                    return `<tr><td>${i + 1}</td><td>${escapeHtml(r.TagBoxCode || "-")}</td>` +
                        `<td>${escapeHtml(r.UniqueSerialNo || "-")}</td>` +
                        `<td class="mono">${escapeHtml(r.InternalID1 || r.EPC || "-")}</td>` +
                        dateCells(r).map((d) => `<td class="dt">${escapeHtml(d)}</td>`).join("") +
                        `<td class="${active ? "ok" : "bad"}">${active ? "Active" : "Inactive"}</td></tr>`;
                }).join("")
                : `<tr><td colspan="${COL_COUNT}" style="text-align:center">No tags found</td></tr>`;

            const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f1f3a; font-size: 11px; margin: 0; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; }
  h1 { font-size: 17px; margin: 0 0 3px; }
  .sub { font-size: 12px; color: #334155; }
  .meta { text-align: right; color: #64748b; font-size: 10px; }
  .cards { margin: 8px 0 10px; font-size: 11.5px; }
  .cards span { margin-right: 18px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { background: #1e3a8a; color: #fff; text-align: left; padding: 5px 6px; font-size: 10.5px;
       -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  td { border-bottom: 1px solid #e3e8ef; padding: 4px 6px; }
  tr { page-break-inside: avoid; }
  .mono { font-family: "Courier New", monospace; }
  .dt { white-space: nowrap; font-size: 10px; }
  .ok { color: #15803d; font-weight: bold; }
  .bad { color: #b91c1c; font-weight: bold; }
</style></head><body>
<div class="top">
  <div><h1>${escapeHtml(title)}</h1><div class="sub">${escapeHtml(sub)}</div></div>
  <div class="meta">Printed: ${escapeHtml(nowText())}${query ? `<br>Search: ${escapeHtml(query)}` : ""}</div>
</div>
<div class="cards">
  <span><b>Total Tags:</b> ${fmtNum(cards.totalTags)}</span>
  <span><b>Active Tags:</b> ${fmtNum(cards.activeTags)}</span>
  <span><b>Inactive Tags:</b> ${fmtNum(cards.inactiveTags)}</span>
</div>
<table>
  <thead><tr><th style="width:40px">Sl No</th><th>Box ID</th><th>Unique Serial No</th><th>RFID</th>${DATE_COLUMNS.map((c) => `<th>${escapeHtml(c.label)}</th>`).join("")}<th style="width:55px">Status</th></tr></thead>
  <tbody>${rowsHtml}</tbody>
</table>
</body></html>`;

            // print from a hidden frame: no popup window, nothing else on the page is printed
            const frame = document.createElement("iframe");
            frame.setAttribute("aria-hidden", "true");
            frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
            document.body.appendChild(frame);
            const fdoc = frame.contentWindow.document;
            fdoc.open();
            fdoc.write(html);
            fdoc.close();
            const cleanup = () => setTimeout(() => frame.remove(), 1000);
            frame.contentWindow.onafterprint = cleanup;
            setTimeout(() => {
                frame.contentWindow.focus();
                frame.contentWindow.print();
                // browsers without onafterprint
                setTimeout(() => { if (document.body.contains(frame)) frame.remove(); }, 60000);
            }, 250);
        } catch (e) {
            console.error("printTags", e);
            setExportError(e.response?.data?.message || e.message || "Unable to print");
        } finally {
            setPrinting(false);
        }
    };

    const safeName = (s) => String(s || "").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");

    const [exportingXls, setExportingXls] = useState(false);

    const exportExcel = async () => {
        if (!entity || !entity.ids) return;
        setExportingXls(true);
        setExportError("");
        try {
            const { all, cards } = await fetchAllTags();
            const wb = new ExcelJS.Workbook();
            wb.created = new Date();
            const ws = wb.addWorksheet("Tags", { views: [{ state: "frozen", ySplit: 6 }] });
            ws.columns = [
                { key: "sl", width: 8 },
                { key: "box", width: 16 },
                { key: "serial", width: 22 },
                { key: "rfid", width: 32 },
                ...DATE_COLUMNS.map((c) => ({ key: c.key, width: 22 })),
                { key: "status", width: 12 },
            ];
            const lastCol = ws.getColumn(COL_COUNT).letter;

            ws.mergeCells(`A1:${lastCol}1`);
            ws.getCell("A1").value = `${entityLabel} Tags`;
            ws.getCell("A1").font = { bold: true, size: 14 };
            ws.mergeCells(`A2:${lastCol}2`);
            ws.getCell("A2").value = `${entity.name || ""}${entity.code ? ` (${entity.code})` : ""}`;
            ws.mergeCells(`A3:${lastCol}3`);
            ws.getCell("A3").value = `Exported: ${nowText()}${query ? `   Search: ${query}` : ""}`;
            ws.getCell("A3").font = { color: { argb: "FF64748B" } };
            ws.getRow(4).values = [
                `Total Tags: ${Number(cards.totalTags) || 0}`,
                "",
                `Active Tags: ${Number(cards.activeTags) || 0}`,
                `Inactive Tags: ${Number(cards.inactiveTags) || 0}`,
            ];
            ws.mergeCells("A4:B4");
            ws.getRow(4).font = { bold: true };

            const head = ws.getRow(6);
            head.values = HEADERS;
            head.eachCell((c) => {
                c.font = { bold: true, color: { argb: "FFFFFFFF" } };
                c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
                c.alignment = { vertical: "middle" };
            });

            all.forEach((r, i) => {
                const active = String(r.Status) === "1";
                const row = ws.addRow([
                    i + 1,
                    r.TagBoxCode || "-",
                    r.UniqueSerialNo || "-",
                    r.InternalID1 || r.EPC || "-",
                    ...dateCells(r),
                    active ? "Active" : "Inactive",
                ]);
                row.getCell(COL_COUNT).font = { bold: true, color: { argb: active ? "FF15803D" : "FFB91C1C" } };
            });
            if (all.length === 0) ws.addRow(["No tags found"]);
            ws.autoFilter = { from: "A6", to: `${lastCol}6` };

            const buffer = await wb.xlsx.writeBuffer();
            saveAs(
                new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
                `${safeName(entityLabel)}_${safeName(entity.code) || "tags"}_tags.xlsx`,
            );
        } catch (e) {
            console.error("exportExcel", e);
            setExportError(e.response?.data?.message || e.message || "Unable to export Excel");
        } finally {
            setExportingXls(false);
        }
    };

    const exportPdf = async () => {
        if (!entity || !entity.ids) return;
        setExporting(true);
        setExportError("");
        try {
            const { all, cards } = await fetchAllTags();

            const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
            const pageWidth = doc.internal.pageSize.getWidth();
            const now = nowText();

            doc.setFont("helvetica", "bold");
            doc.setFontSize(15);
            doc.text(`${entityLabel} Tags`, 14, 16);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(10);
            doc.text(`${entity.name || ""}${entity.code ? ` (${entity.code})` : ""}`, 14, 23);
            doc.setTextColor(100);
            doc.text(`Generated: ${now}`, pageWidth - 14, 16, { align: "right" });
            if (query) doc.text(`Search: ${query}`, pageWidth - 14, 23, { align: "right" });
            doc.setTextColor(0);

            const fmtNum = (n) => (n === null || n === undefined ? "-" : Number(n).toLocaleString("en-IN"));
            doc.setFontSize(10);
            doc.text(
                `Total Tags: ${fmtNum(cards.totalTags)}    Active Tags: ${fmtNum(cards.activeTags)}    Inactive Tags: ${fmtNum(cards.inactiveTags)}`,
                14, 31,
            );

            autoTable(doc, {
                startY: 36,
                head: [HEADERS],
                body: all.map((r, i) => [
                    i + 1,
                    r.TagBoxCode || "-",
                    r.UniqueSerialNo || "-",
                    r.InternalID1 || r.EPC || "-",
                    ...dateCells(r),
                    String(r.Status) === "1" ? "Active" : "Inactive",
                ]),
                styles: { fontSize: 7.5, cellPadding: 1.8 },
                headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: "bold" },
                columnStyles: { 0: { cellWidth: 12 }, 3: { font: "courier" }, [STATUS_INDEX]: { cellWidth: 17 } },
                didParseCell: (cell) => {
                    if (cell.section === "body" && cell.column.index === STATUS_INDEX) {
                        cell.cell.styles.textColor = cell.cell.raw === "Active" ? [21, 128, 61] : [185, 28, 28];
                    }
                },
            });
            if (all.length === 0) {
                doc.setFontSize(10);
                doc.text("No tags found", 14, doc.lastAutoTable.finalY + 8);
            }

            // "Page X of Y" once the total page count is known
            const pageCount = doc.internal.getNumberOfPages();
            for (let p = 1; p <= pageCount; p++) {
                doc.setPage(p);
                doc.setFontSize(8);
                doc.setTextColor(120);
                doc.text(`Page ${p} of ${pageCount}`, pageWidth - 14, doc.internal.pageSize.getHeight() - 8, { align: "right" });
            }
            doc.setTextColor(0);

            const safe = (s) => String(s || "").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
            doc.save(`${safe(entityLabel)}_${safe(entity.code) || "tags"}_tags.pdf`);
        } catch (e) {
            console.error("exportPdf", e);
            setExportError(e.response?.data?.message || e.message || "Unable to export PDF");
        } finally {
            setExporting(false);
        }
    };

    // wait for the user to stop typing before searching
    useEffect(() => {
        const t = setTimeout(() => { setPage(1); setQuery(search.trim()); }, 400);
        return () => clearTimeout(t);
    }, [search]);

    const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
    const first = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
    const last = Math.min(page * PAGE_SIZE, total);

    return (
        <Modal animation={false} show={Boolean(entity)} onHide={onClose} size="xl" centered>
            <Modal.Header closeButton>
                <Modal.Title style={{ fontSize: 17 }}>
                    <i className="fa fa-tags me-2" />
                    {entityLabel} Tags
                    {entity && (
                        <div style={{ fontSize: 13, fontWeight: 500, color: "#64748b", marginTop: 2 }}>
                            {entity.name} {entity.code ? `(${entity.code})` : ""}
                        </div>
                    )}
                </Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <div className="row g-2 mb-3">
                    {SUMMARY_CARDS.map((c) => (
                        <div className="col-4" key={c.key}>
                            <div style={{
                                display: "flex", alignItems: "center", gap: 10, padding: "10px 12px",
                                border: "1px solid #e3e8ef", borderLeft: `4px solid ${c.color}`, borderRadius: 8, background: "#fff",
                            }}>
                                <span style={{
                                    width: 34, height: 34, borderRadius: 8, display: "inline-flex", alignItems: "center",
                                    justifyContent: "center", background: c.soft, color: c.color, flexShrink: 0,
                                }}>
                                    <i className={`fa ${c.icon}`} aria-hidden="true" />
                                </span>
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: 11, fontWeight: 650, color: "#64748b", textTransform: "uppercase", letterSpacing: ".04em" }}>
                                        {c.label}
                                    </div>
                                    <div style={{ fontSize: 20, fontWeight: 750, color: c.color, lineHeight: 1.2 }}>
                                        {summary[c.key] === null ? "—" : Number(summary[c.key]).toLocaleString("en-IN")}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                    <b>{query ? `Matching Tags: ${total.toLocaleString("en-IN")}` : "Tag List"}</b>
                    <div className="d-flex flex-column align-items-end gap-2">
                        <input
                            type="search"
                            className="form-control form-control-sm"
                            style={{ width: 300, maxWidth: "100%" }}
                            placeholder="Search Box ID / Serial No / RFID"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        <div className="d-flex align-items-center justify-content-end gap-2 flex-nowrap">
                        {canExport && (<>
                        <Button
                            size="sm"
                            variant="outline-danger"
                            onClick={exportPdf}
                            disabled={exporting || printing || exportingXls || loading || total === 0}
                            title={total === 0 ? "No tags to export" : "Download these tags as PDF"}
                            style={{ whiteSpace: "nowrap" }}
                        >
                            <i className={`fa ${exporting ? "fa-spinner fa-spin" : "fa-file-pdf"} me-1`} />
                            {exporting ? "Exporting..." : "Export PDF"}
                        </Button>
                        <Button
                            size="sm"
                            variant="outline-success"
                            onClick={exportExcel}
                            disabled={exportingXls || exporting || printing || loading || total === 0}
                            title={total === 0 ? "No tags to export" : "Download these tags as Excel"}
                            style={{ whiteSpace: "nowrap" }}
                        >
                            <i className={`fa ${exportingXls ? "fa-spinner fa-spin" : "fa-file-excel"} me-1`} />
                            {exportingXls ? "Exporting..." : "Export Excel"}
                        </Button>
                        </>)}
                        {canPrint && (
                        <Button
                            size="sm"
                            variant="outline-primary"
                            onClick={printTags}
                            disabled={printing || exporting || exportingXls || loading || total === 0}
                            title={total === 0 ? "No tags to print" : "Print these tags"}
                            style={{ whiteSpace: "nowrap" }}
                        >
                            <i className={`fa ${printing ? "fa-spinner fa-spin" : "fa-print"} me-1`} />
                            {printing ? "Preparing..." : "Print"}
                        </Button>
                        )}
                        </div>
                    </div>
                </div>
                {exportError && <div className="text-danger small mb-2">{exportError}</div>}

                <div className="table-responsive">
                    <table className="table table-bordered table-sm mb-0">
                        <thead>
                            <tr>
                                <th style={{ width: 70 }}>Sl No</th>
                                <th>Box ID</th>
                                <th>Unique Serial No</th>
                                <th>RFID</th>
                                {DATE_COLUMNS.map((c) => (
                                    <th key={c.key} style={{ whiteSpace: "nowrap" }}>{c.label}</th>
                                ))}
                                <th style={{ width: 90 }}>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && (
                                <tr><td colSpan={COL_COUNT} className="text-center">Loading…</td></tr>
                            )}
                            {!loading && error && (
                                <tr><td colSpan={COL_COUNT} className="text-center text-danger">{error}</td></tr>
                            )}
                            {!loading && !error && rows.length === 0 && (
                                <tr><td colSpan={COL_COUNT} className="text-center">No tags found</td></tr>
                            )}
                            {!loading && !error && rows.map((r, i) => {
                                const active = String(r.Status) === "1";
                                return (
                                    <tr key={r.SLNo}>
                                        <td>{first + i}</td>
                                        <td>{r.TagBoxCode || "-"}</td>
                                        <td>{r.UniqueSerialNo || "-"}</td>
                                        <td style={{ fontFamily: "monospace" }}>{r.InternalID1 || r.EPC || "-"}</td>
                                        {dateCells(r).map((d, k) => (
                                            <td key={DATE_COLUMNS[k].key} style={{ whiteSpace: "nowrap" }}>{d}</td>
                                        ))}
                                        <td>
                                            <span className={`badge ${active ? "bg-success" : "bg-danger"}`}>
                                                {active ? "Active" : "Inactive"}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <div className="d-flex align-items-center justify-content-between mt-2">
                    <small className="text-muted">
                        Showing {first} to {last} of {total.toLocaleString("en-IN")} tags
                    </small>
                    <div className="d-flex align-items-center gap-2">
                        <Button size="sm" variant="outline-primary" disabled={loading || page <= 1}
                            onClick={() => setPage((p) => p - 1)}>Previous</Button>
                        <small>Page {page} of {totalPages}</small>
                        <Button size="sm" variant="outline-primary" disabled={loading || page >= totalPages}
                            onClick={() => setPage((p) => p + 1)}>Next</Button>
                    </div>
                </div>
            </Modal.Body>
            <Modal.Footer>
                <Button onClick={onClose}><i className="fa fa-window-close"></i> Close</Button>
            </Modal.Footer>
        </Modal>
    );
}
