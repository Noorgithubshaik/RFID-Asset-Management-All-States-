import React, { useEffect, useState } from "react";

/*
 * Summary card used on the Tags & Assignments pages
 * (Dept, Rice Mill, Buffer Godown, MLS Point, Fair Price Shop).
 *
 * Styled to match the "RFID Tag Inventory" tiles on the dashboard
 * (welcome.js .rm-tile): white tile, small tinted icon square next to the
 * label, big number below, same colours, same rise-in and count-up.
 *
 * Props stay as before: { label, value, icon, accent }.
 * The colour is picked from the icon so every figure has the same colour
 * here as on the dashboard; `accent` is only used for unknown icons.
 */

// same palette as the dashboard tiles (welcome.js)
const ICON_COLORS = {
  "fa-box": { color: "#1e3a8a", soft: "#e8edfb" },          // Total Tag Boxes
  "fa-box-open": { color: "#15803d", soft: "#e7f6ec" },     // Assigned Tag Boxes
  "fa-layer-group": { color: "#475569", soft: "#eef1f6" },  // Max Tags per Box
  "fa-tags": { color: "#6d28d9", soft: "#f3edff" },         // Total RFID Tags
  "fa-tag": { color: "#1d4ed8", soft: "#e8effd" },          // Assigned RFID Tags
  "fa-check-circle": { color: "#15803d", soft: "#e7f6ec" }, // Active RFID Tags
  "fa-times-circle": { color: "#b91c1c", soft: "#fdecec" }, // Inactive RFID Tags
};

const isNum = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));

// "#4a63d3" -> "rgba(74,99,211,a)"
const tint = (hex, a) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return "#eef1f6";
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// same count-up as the dashboard: 0 -> value in 1.2 s, ease-out
function useCountUp(value, duration = 1200) {
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!isNum(value)) {
      setShown(null);
      return undefined;
    }
    const target = Number(value);
    if (prefersReducedMotion()) {
      setShown(target);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      setShown(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return shown;
}

// same values as the dashboard's .rm-tile / .rm-in
const CSS = `
.rm-sc {
  flex: 1 1 200px; min-width: 180px;
  display: flex; flex-direction: column; gap: 8px;
  padding: 14px; background: #fff;
  border: 1px solid #e3e8ef; border-radius: 12px;
  box-shadow: 0 1px 2px rgba(15, 31, 58, .04);
  animation: rm-sc-in .5s ease both;
  transition: transform .2s, box-shadow .2s;
}
.rm-sc:nth-child(2) { animation-delay: 50ms; }
.rm-sc:nth-child(3) { animation-delay: 100ms; }
.rm-sc:nth-child(4) { animation-delay: 150ms; }
.rm-sc:nth-child(5) { animation-delay: 200ms; }
.rm-sc:nth-child(6) { animation-delay: 250ms; }
.rm-sc:hover { transform: translateY(-2px); box-shadow: 0 10px 20px -12px rgba(15, 31, 58, .25); }
.rm-sc-head {
  display: flex; align-items: center; gap: 8px; min-width: 0;
  font-size: 11px; font-weight: 650; color: #64748b;
}
.rm-sc-head span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rm-sc-head i {
  flex: 0 0 26px; width: 26px; height: 26px; border-radius: 7px;
  display: inline-flex; align-items: center; justify-content: center; font-size: 12px;
}
.rm-sc-val { font-size: 24px; font-weight: 800; letter-spacing: -.4px; color: #0f1f3a; font-variant-numeric: tabular-nums; }

@keyframes rm-sc-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }

[data-theme="dark"] .rm-sc { background: #131c31; border-color: #243150; }
[data-theme="dark"] .rm-sc-head { color: #93a2c4; }
[data-theme="dark"] .rm-sc-val { color: #eef2fb; }

@media (prefers-reduced-motion: reduce) {
  .rm-sc { animation: none; transition: none; }
}
`;

// the <style> block is added once per page, however many cards there are
let cssInjected = false;
const injectCss = () => {
  if (cssInjected || typeof document === "undefined") return;
  const el = document.createElement("style");
  el.setAttribute("data-rm-summary-card", "");
  el.textContent = CSS;
  document.head.appendChild(el);
  cssInjected = true;
};

export default function SummaryCard({ label, value, icon, accent = "#475569" }) {
  injectCss();
  const shown = useCountUp(value);
  const c = ICON_COLORS[icon] || { color: accent, soft: tint(accent, 0.12) };

  return (
    <div className="rm-sc">
      <div className="rm-sc-head" title={label}>
        <i className={`fa ${icon}`} style={{ background: c.soft, color: c.color }} aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="rm-sc-val">
        {/* "–" while the figure is unavailable, as on the dashboard */}
        {isNum(value) ? Number(shown ?? 0).toLocaleString("en-IN") : "–"}
      </div>
    </div>
  );
}
