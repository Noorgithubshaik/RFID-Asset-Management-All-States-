// PDF documents of a dispatch, made in the browser from the /dispatchRoutes/get response:
//   CMR / delivery order  - what is sent, from where to where, vehicle, driver, grade, bag type, signatures
//   Truck sheet           - the load: tag boxes and every tag on the truck, for the gate / weighbridge
//   Way bill              - consignor, consignee, vehicle, quantity, with a QR code of the document number
//   Acknowledgement receipt - the destination's FAQ / moisture readings and result
// jspdf, jspdf-autotable and qrcode are loaded when a document is made (they are not in the first download).
import { currentState, stateColors } from "./stateConfig.js";

// header band and table headings use the selected state's colour
const brandRgb = () => stateColors(currentState()).rgb.map(Math.round);
const GREY = [90, 98, 110];

const dmy = (s) => {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}${String(s).length > 10 ? String(s).slice(10, 16) : ""}` : s || "-";
};
const val = (v, suffix = "") => (v === null || v === undefined || v === "" ? "-" : `${v}${suffix}`);
const yn = (b) => (b ? "Yes" : "No");
const mt = (qtl) => (qtl === null || qtl === undefined ? null : Number((qtl / 10).toFixed(3)));

async function start(title, d, orientation = "portrait") {
  const [{ default: jsPDF }, { default: autoTable }, qrMod] = await Promise.all([import("jspdf"), import("jspdf-autotable"), import("qrcode")]);
  const QR = qrMod.default || qrMod; // qrcode is a CommonJS module
  const doc = new jsPDF({ orientation, unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  const state = currentState();
  const qr = await QR.toDataURL(`${d.no}|UAN ${d.uan}|${d.vehicle || ""}`, { margin: 1, width: 220 });
  doc.setFillColor(...brandRgb());
  doc.rect(0, 0, w, 24, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold").setFontSize(13).text(state.dept, 12, 10);
  doc.setFont("helvetica", "normal").setFontSize(9).text(`Government of ${state.name}  |  RFID Asset Management`, 12, 16);
  doc.setFontSize(8.5).text(`Generated ${new Date().toLocaleString("en-IN")}`, 12, 21);
  doc.addImage(qr, "PNG", w - 26, 1, 22, 22);
  doc.setTextColor(20);
  doc.setFont("helvetica", "bold").setFontSize(15).text(title, w / 2, 34, { align: "center" });
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...GREY).text(`${d.no}   |   UAN ${d.uan}   |   Season ${d.season}`, w / 2, 40, { align: "center" });
  doc.setTextColor(20);
  return { doc, autoTable, w, y: 46 };
}

// two label/value pairs per row
function facts(ctx, rows, startY) {
  const body = [];
  for (let i = 0; i < rows.length; i += 2) {
    const a = rows[i];
    const b = rows[i + 1] || ["", ""];
    body.push([a[0], a[1], b[0], b[1]]);
  }
  ctx.autoTable(ctx.doc, {
    startY, body, theme: "grid", margin: { left: 12, right: 12 },
    styles: { fontSize: 9, cellPadding: 2, lineColor: [210, 214, 220], lineWidth: 0.2 },
    columnStyles: { 0: { fontStyle: "bold", fillColor: [243, 246, 244], cellWidth: 36 }, 1: { cellWidth: "auto" }, 2: { fontStyle: "bold", fillColor: [243, 246, 244], cellWidth: 36 }, 3: { cellWidth: "auto" } },
  });
  return ctx.doc.lastAutoTable.finalY;
}

function signatures(doc, y, labels) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  let top = y + 22;
  if (top > h - 30) { doc.addPage(); top = 40; }
  const gap = (w - 24) / labels.length;
  doc.setFontSize(9).setTextColor(...GREY);
  labels.forEach((l, i) => {
    const x = 12 + i * gap;
    doc.setDrawColor(120).line(x + 2, top, x + gap - 6, top);
    doc.text(l, x + 2, top + 5);
  });
}

function footer(doc, no) {
  const n = doc.internal.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i += 1) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(...GREY);
    doc.text(`${no} - computer generated`, 12, h - 6);
    doc.text(`Page ${i} of ${n}`, w - 12, h - 6, { align: "right" });
  }
}

const party = (p) => `${p.name || "-"} (${p.code})`;

const deliveryRows = (d) => [
  ["Document no.", d.no], ["UAN", d.uan],
  ["Leg", d.legLabel], ["Season", d.season],
  [`From (${d.from.partyLabel})`, party(d.from)], [`To (${d.to.partyLabel})`, party(d.to)],
  ["Vehicle no.", val(d.vehicle)], ["Driver", val(d.driverName)],
  ["Driver licence no.", val(d.licenceNo)], ["Driver contact", val(d.driverMobile)],
  ["Way bill no.", val(d.wayBillNo)], ["Way bill date", dmy(d.wayBillDate)],
  ["Commodity", val(d.commodity)], ["Grade code", val(d.gradeCode)],
  ["Bag type", val(d.bagType)], ["No. of bags", val(d.expectedBags)],
  ["Quantity (quintals)", val(d.quintals)], ["Net weight (MT)", val(d.netWeightMT ?? mt(d.quintals))],
  ["Broken %", val(d.brokenPercent)], ["Fine rice", yn(d.fineRice)],
  ["Last consignment", yn(d.lastConsignment)], ["Status", d.status],
];

// ---------------------------------------------------------------- CMR / delivery order
export async function makeCmrPdf(data) {
  const d = data.dispatch;
  const ctx = await start(d.leg === "RM_GD" ? "CUSTOM MILLED RICE (CMR) DELIVERY ORDER" : "DELIVERY ORDER", d);
  let y = facts(ctx, deliveryRows(d), ctx.y);
  if (d.lastConsignment) {
    ctx.doc.setFontSize(8.5).setTextColor(...GREY);
    const note = "Last consignment: loose rice left in kilograms is counted as one extra bag. That extra bag is not included in No. of bags.";
    ctx.doc.text(ctx.doc.splitTextToSize(note, ctx.w - 24), 12, y + 6);
    y += 12;
  }
  if (d.remarks) {
    ctx.doc.setFontSize(9).setTextColor(20).text(`Remarks: ${d.remarks}`, 12, y + 7);
    y += 8;
  }
  ctx.autoTable(ctx.doc, {
    startY: y + 6, theme: "grid", margin: { left: 12, right: 12 },
    head: [["Tag box", "Tags", "Received", "Missing"]],
    body: (data.boxes || []).map((b) => [b.box, b.tags, b.received, b.missing]),
    foot: [["Total tags on this truck", d.tagsLoaded, d.tagsReceived, Math.max(0, d.tagsLoaded - d.tagsReceived)]],
    headStyles: { fillColor: brandRgb() }, footStyles: { fillColor: [235, 240, 236], textColor: 20 },
    styles: { fontSize: 9, cellPadding: 1.8 },
  });
  signatures(ctx.doc, ctx.doc.lastAutoTable.finalY, ["Rice mill representative", "Driver", "Godown in-charge / receiver"]);
  footer(ctx.doc, d.no);
  return { doc: ctx.doc, name: `CMR_${d.no}.pdf` };
}

// ---------------------------------------------------------------- truck sheet
export async function makeTruckSheetPdf(data) {
  const d = data.dispatch;
  const ctx = await start("TRUCK SHEET", d);
  let y = facts(ctx, [
    [`From (${d.from.partyLabel})`, party(d.from)], [`To (${d.to.partyLabel})`, party(d.to)],
    ["Vehicle no.", val(d.vehicle)], ["Driver", `${val(d.driverName)}${d.driverMobile ? ` / ${d.driverMobile}` : ""}`],
    ["Driver licence no.", val(d.licenceNo)], ["Way bill", d.wayBillNo ? `${d.wayBillNo} (${dmy(d.wayBillDate)})` : "-"],
    ["Bags (declared)", val(d.expectedBags)], ["Tags loaded", val(d.tagsLoaded)],
    ["Dispatched", d.dispatchedOn ? `${dmy(d.dispatchedOn)} by ${val(d.dispatchedBy)}` : "Not dispatched"], ["Status", d.status],
  ], ctx.y);
  if (d.tagsLoaded !== d.expectedBags) {
    ctx.doc.setFontSize(9).setTextColor(180, 35, 24).text(`Check: ${d.tagsLoaded} tags loaded for ${d.expectedBags} bags.`, 12, y + 6);
    ctx.doc.setTextColor(20);
    y += 7;
  }
  ctx.autoTable(ctx.doc, {
    startY: y + 5, theme: "grid", margin: { left: 12, right: 12 },
    head: [["Tag box", "Tags"]], body: (data.boxes || []).map((b) => [b.box, b.tags]),
    headStyles: { fillColor: brandRgb() }, styles: { fontSize: 9, cellPadding: 1.6 }, tableWidth: 80,
  });
  ctx.autoTable(ctx.doc, {
    startY: ctx.doc.lastAutoTable.finalY + 6, theme: "striped", margin: { left: 12, right: 12 },
    head: [["#", "EPC", "QR code", "Tag box", "Status"]],
    body: (data.tags || []).map((t, i) => [i + 1, t.epc, t.qr || "-", t.box || "-", t.status === "Loaded" ? "On the truck" : t.status]),
    headStyles: { fillColor: brandRgb() }, styles: { fontSize: 8, cellPadding: 1.3, font: "courier" },
  });
  signatures(ctx.doc, ctx.doc.lastAutoTable.finalY, ["Loaded by", "Weighbridge / gate", "Driver"]);
  footer(ctx.doc, d.no);
  return { doc: ctx.doc, name: `TruckSheet_${d.no}.pdf` };
}

// ---------------------------------------------------------------- way bill
export async function makeWayBillPdf(data) {
  const d = data.dispatch;
  const ctx = await start("WAY BILL", d);
  const y = facts(ctx, [
    ["Way bill no.", val(d.wayBillNo)], ["Way bill date", dmy(d.wayBillDate)],
    ["Consignor", party(d.from)], ["Consignee", party(d.to)],
    ["Vehicle no.", val(d.vehicle)], ["Driver", val(d.driverName)],
    ["Driver licence no.", val(d.licenceNo)], ["Driver contact", val(d.driverMobile)],
    ["Commodity", val(d.commodity)], ["Grade code", val(d.gradeCode)],
    ["Bag type", val(d.bagType)], ["No. of bags", val(d.expectedBags)],
    ["Net weight (MT)", val(d.netWeightMT ?? mt(d.quintals))], ["Reference (CMR / UAN)", `${d.no} / ${d.uan}`],
  ], ctx.y);
  if (!d.wayBillNo) {
    ctx.doc.setFontSize(9).setTextColor(180, 35, 24).text("No way bill number has been entered for this dispatch (edit the dispatch to add it).", 12, y + 7);
    ctx.doc.setTextColor(20);
  }
  signatures(ctx.doc, y + 6, ["Consignor", "Driver", "Consignee"]);
  footer(ctx.doc, d.no);
  return { doc: ctx.doc, name: `WayBill_${d.wayBillNo || d.no}.pdf` };
}

// ---------------------------------------------------------------- acknowledgement receipt
export async function makeAckPdf(data, limits) {
  const d = data.dispatch;
  const a = d.ack;
  const ctx = await start("TRUCK SHEET ACKNOWLEDGEMENT", d);
  const rows = [
    ["Vehicle no.", val(d.vehicle)], ["Driver", val(d.driverName)],
    [`From (${d.from.partyLabel})`, party(d.from)], [`To (${d.to.partyLabel})`, party(d.to)],
    ["Way bill", d.wayBillNo ? `${d.wayBillNo} (${dmy(d.wayBillDate)})` : "-"], ["Bags / tags", `${d.expectedBags} / ${d.tagsReceived} of ${d.tagsLoaded} received`],
    ["Net weight declared (MT)", val(d.netWeightMT ?? mt(d.quintals))], ["Net weight received (MT)", val(a.netWeightMT)],
    ["Acknowledged on", a.on ? dmy(a.on) : "Pending"], ["Acknowledged by", val(a.by)],
  ];
  const y = facts(ctx, rows, ctx.y);
  const line = (label, v, limit) => [label, val(v, v === null ? "" : " %"), limit === undefined ? "-" : `${limit} % max`, v === null || limit === undefined ? "-" : v > limit ? "OUTSIDE" : "OK"];
  ctx.autoTable(ctx.doc, {
    startY: y + 6, theme: "grid", margin: { left: 12, right: 12 },
    head: [["Fair Average Quality parameter", "Reading", "Limit", "Result"]],
    body: [
      line("Moisture", a.moisture, limits?.moisture),
      line("Broken", a.brokenPercent, limits?.brokenPercent),
      line("Foreign matter", a.foreignMatter, limits?.foreignMatter),
      line("Damaged / discoloured", a.damaged, limits?.damaged),
    ],
    headStyles: { fillColor: brandRgb() }, styles: { fontSize: 9.5, cellPadding: 2 },
    didParseCell: (h) => { if (h.section === "body" && h.column.index === 3 && h.cell.raw === "OUTSIDE") { h.cell.styles.textColor = [180, 35, 24]; h.cell.styles.fontStyle = "bold"; } },
  });
  let ny = ctx.doc.lastAutoTable.finalY + 7;
  ctx.doc.setFontSize(10).setTextColor(20).text(`Overall: ${a.faqOk === null ? "-" : a.faqOk ? "Within FAQ limits" : "Outside FAQ limits (flagged)"}`, 12, ny);
  if (a.remarks) { ny += 6; ctx.doc.setFontSize(9).text(ctx.doc.splitTextToSize(`Remarks: ${a.remarks}`, ctx.w - 24), 12, ny); ny += 6; }
  ctx.doc.setFontSize(8.5).setTextColor(...GREY).text("I have verified the load against the truck sheet and way bill and the readings above are correct.", 12, ny + 7);
  signatures(ctx.doc, ny + 8, ["Receiving officer", "Driver"]);
  footer(ctx.doc, d.no);
  return { doc: ctx.doc, name: `Acknowledgement_${d.no}.pdf` };
}

export const DOCS = {
  cmr: { label: "CMR / delivery order", make: makeCmrPdf },
  truck: { label: "Truck sheet", make: makeTruckSheetPdf },
  waybill: { label: "Way bill", make: makeWayBillPdf },
  ack: { label: "Acknowledgement receipt", make: makeAckPdf },
};

// make a document and download it (open: true shows it in a new tab instead)
export async function downloadDispatchDoc(kind, data, { limits, open = false } = {}) {
  const spec = DOCS[kind];
  if (!spec) throw new Error(`Unknown document ${kind}`);
  const { doc, name } = await spec.make(data, limits);
  if (open) window.open(doc.output("bloburl"), "_blank", "noopener");
  else doc.save(name);
  return name;
}
