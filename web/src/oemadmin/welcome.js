import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

import { can, isSuperAdmin } from "./../common/permissions.js";
import { currentState, stateColors } from "./../common/stateConfig.js";

import "../assets/css/admin-page-theme.css";
import "../assets/css/bootstrap.min.css";
import "../assets/css/icons.min.css";
import "../assets/css/app.min.css";

import SideMenu from "./../includes/oemadmin/sidemenu";
import TopMenu from "./../includes/oemadmin/topbar.js";

import { Chart as ChartJS, ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from "chart.js";
import { Doughnut, Bar } from "react-chartjs-2";

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

// =====================================================================
// Dashboard (redesigned). Every tag figure comes from one rule - where the tag is now -
// so the numbers agree with each other and with Inventory / RFID Tracking.
//   1. six key numbers          GET /dashboardRoutes/getOverview
//   2. the distribution flow    (same call)
//   3. things to act on         (same call)
//   4. dispatches               (same call)
//   5. locations                (same call)
//   6. tag movement             POST /tagsHistoryRoutes/getActivitySummary
//   7. registration & packing   GET /dashboardRoutes/getOperationsSummary
// The previous dashboard is kept in db_backups/welcome.before-redesign.js.
// =====================================================================

/* ------------------------------------------------------------ helpers */

const isNum = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const fmt = (v) => (isNum(v) ? Number(v).toLocaleString("en-IN") : "–");
const pct = (part, whole) => (isNum(part) && isNum(whole) && Number(whole) > 0 ? (Number(part) / Number(whole)) * 100 : null);
const fmtPct = (p) => (p === null ? "–" : `${p >= 99.95 || p === 0 ? p.toFixed(0) : p.toFixed(1)}%`);
const api = (path) => `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}/${path}`;

function useCountUp(value, duration = 900) {
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!isNum(value)) { setShown(null); return undefined; }
    const target = Number(value);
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
function Num({ value }) {
  const n = useCountUp(value);
  return <>{isNum(value) ? fmt(n) : "–"}</>;
}

// a card that opens a page when the user may open it (otherwise it stays plain)
const useGo = () => {
  const navigate = useNavigate();
  return (to, perm, menu = "") => {
    const ok = perm === "superadmin" ? isSuperAdmin() : !perm || can(perm);
    if (!to || !ok) return {};
    const go = () => { localStorage.setItem("OPEN_MENU", menu); navigate(to); };
    return {
      role: "link", tabIndex: 0, "data-link": "1", onClick: go,
      onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } },
    };
  };
};

const fmtDay = (ymd) => {
  const [y, m, d] = String(ymd).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};
const fmtClock = (s) => {
  if (!s) return "–";
  const [d, t = ""] = String(s).split(" ");
  const [y, m, dd] = d.split("-").map(Number);
  return `${new Date(y, m - 1, dd).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} ${t.slice(0, 5)}`;
};

/* ------------------------------------------------------------ styles */

const styles = `
  .db { max-width: 1680px; margin: 0 auto; color: #0f1f3a; }
  @keyframes db-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  @keyframes db-blink { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
  @keyframes db-rot { to { transform: rotate(360deg); } }
  .db-in { animation: db-in .45s ease both; }
  @media (prefers-reduced-motion: reduce) { .db-in { animation: none; } }
  [data-link] { cursor: pointer; }
  [data-link]:focus-visible { outline: 3px solid rgba(29,78,216,.35); outline-offset: 2px; }

  /* banner */
  .db-banner { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
    padding: 18px 22px; margin-bottom: 18px; border-radius: 14px; color: #fff;
    background:
      radial-gradient(600px 220px at 100% 0%, rgba(25,160,124,.35), transparent 70%),
      linear-gradient(120deg, #081a2c 0%, #0b2239 45%, #0d3b3a 100%);
    box-shadow: 0 12px 28px -14px rgba(8,26,44,.7); }
  .db-banner::before { content: ""; position: absolute; inset: 0 0 auto 0; height: 3px; background: linear-gradient(90deg, var(--state-accent, #0f7a5f), #19a07c 55%, #d4a017); }
  .db-banner .eyebrow { font-size: 10.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #fcd34d; }
  .db-banner h1 { margin: 5px 0 3px; font-size: 21px; font-weight: 750; color: #fff; }
  .db-banner p { margin: 0; font-size: 12.5px; color: #c7d4ea; }
  .db-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .db-live { display: inline-flex; align-items: center; gap: 7px; padding: 7px 11px; border-radius: 8px; background: rgba(255,255,255,.1);
    border: 1px solid rgba(255,255,255,.16); font-size: 11.5px; color: #e2e8f5; }
  .db-live .dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; animation: db-blink 1.6s infinite; }
  .db-btn { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 13px; border-radius: 8px; border: 1px solid rgba(255,255,255,.25);
    background: #fff; color: #0b2239; font-size: 12px; font-weight: 650; }
  .db-btn.ghost { background: transparent; color: #fff; }
  .db-btn:disabled { opacity: .7; }
  .db-spin { animation: db-rot 1s linear infinite; }
  .db-season { height: 34px; border-radius: 8px; border: 1px solid rgba(255,255,255,.25); background: rgba(255,255,255,.12); color: #fff; font-size: 12px; padding: 0 8px; }
  .db-season option { color: #0f1f3a; }
  .db-err { margin-bottom: 16px; padding: 10px 14px; border-radius: 10px; border: 1px solid #fecdca; background: #fef3f2; color: #b42318; font-size: 12.5px; }

  /* section titles and boxes */
  .db-sec { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin: 4px 0 10px; flex-wrap: wrap; }
  .db-sec h2 { margin: 0; font-size: 13px; font-weight: 750; letter-spacing: .06em; text-transform: uppercase; color: #1e3a66; display: flex; align-items: center; gap: 9px; }
  .db-sec h2::before { content: ""; width: 4px; height: 16px; border-radius: 2px; background: linear-gradient(180deg, #19a07c, #0c6650); }
  .db-sec span { font-size: 11.5px; color: #64748b; }
  .db-box { height: calc(100% - 18px); margin-bottom: 18px; background: #fff; border: 1px solid #e3e8ef; border-radius: 12px; box-shadow: 0 1px 2px rgba(15,31,58,.04); }
  .db-box-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px; border-bottom: 1px solid #eef1f6; flex-wrap: wrap; }
  .db-box-head h3 { margin: 0; font-size: 13px; font-weight: 700; color: #1e293b; }
  .db-box-head small { color: #64748b; font-size: 11px; }
  .db-box-body { padding: 14px 16px; }
  .db-chart { position: relative; height: 250px; }
  .db-empty { color: #64748b; font-size: 12.5px; padding: 18px 4px; text-align: center; }

  /* 1. key numbers */
  .db-kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
  .db-kpi { background: #fff; border: 1px solid #e3e8ef; border-radius: 12px; padding: 13px 14px; display: flex; flex-direction: column; gap: 6px; min-width: 0;
    transition: transform .15s, box-shadow .15s; border-top: 3px solid var(--c); }
  .db-kpi[data-link]:hover { transform: translateY(-2px); box-shadow: 0 10px 20px -12px rgba(15,31,58,.3); }
  .db-kpi .h { display: flex; align-items: center; gap: 8px; font-size: 11.5px; font-weight: 650; color: #475569; }
  .db-kpi .h i { width: 28px; height: 28px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; background: var(--s); color: var(--c); flex-shrink: 0; }
  .db-kpi .v { font-size: 25px; font-weight: 800; letter-spacing: -.4px; line-height: 1.1; }
  .db-kpi .f { font-size: 11.5px; color: #64748b; }
  @media (max-width: 1399px) { .db-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 767px) { .db-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

  /* 2. flow */
  .db-flow { display: flex; align-items: stretch; gap: 0; overflow-x: auto; padding: 4px 2px 6px; }
  .db-node { flex: 1 1 0; min-width: 132px; border: 1px solid #e3e8ef; border-radius: 12px; padding: 12px; text-align: center; background: #fff; transition: border-color .15s, box-shadow .15s; }
  .db-node[data-link]:hover { border-color: var(--ui-primary, #0f7a5f); box-shadow: 0 8px 18px -12px rgba(15,31,58,.35); }
  .db-node.muted { background: #f8fafc; }
  .db-node .ic { width: 38px; height: 38px; border-radius: 50%; margin: 0 auto 6px; display: flex; align-items: center; justify-content: center; background: var(--ui-primary-soft, #e6f4ef); color: var(--ui-primary, #0f7a5f); font-size: 15px; }
  .db-node.muted .ic { background: #eef1f5; color: #64748b; }
  .db-node .lbl { font-size: 12px; font-weight: 700; color: #334155; }
  .db-node .big { font-size: 22px; font-weight: 800; line-height: 1.15; margin-top: 2px; }
  .db-node .sub { font-size: 11px; color: #64748b; }
  .db-arrow { flex: 0 0 74px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: #94a3b8; font-size: 10.5px; text-align: center; padding: 0 4px; }
  .db-arrow i { font-size: 15px; }
  .db-arrow b { display: inline-block; padding: 2px 8px; border-radius: 10px; background: #fff4ed; color: #b54708; font-size: 11.5px; }
  .db-arrow b.zero { background: #f2f4f7; color: #98a2b3; }

  /* 3. alerts */
  .db-alerts { list-style: none; margin: 0; padding: 0; }
  .db-alerts li { display: flex; gap: 12px; align-items: flex-start; padding: 10px 4px; border-bottom: 1px dashed #e8ecf2; }
  .db-alerts li:last-child { border-bottom: 0; }
  .db-alerts li[data-link]:hover { background: #f8fafc; }
  .db-alerts .ic { width: 30px; height: 30px; border-radius: 8px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; }
  .db-alerts .danger .ic { background: #fef3f2; color: #b42318; }
  .db-alerts .warning .ic { background: #fffaeb; color: #b54708; }
  .db-alerts .info .ic { background: #eff8ff; color: #175cd3; }
  .db-alerts b { display: block; font-size: 13px; color: #1e293b; }
  .db-alerts small { color: #64748b; font-size: 11.5px; }
  .db-alerts .go { margin-left: auto; color: #94a3b8; align-self: center; }
  .db-ok { display: flex; gap: 10px; align-items: center; color: #067647; font-size: 13px; font-weight: 600; padding: 14px 4px; }

  /* 4. dispatch */
  .db-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .db-table th { background: #f8fafc; color: #475569; font-weight: 650; font-size: 11.5px; padding: 8px 10px; text-align: left; white-space: nowrap; }
  .db-table td { padding: 8px 10px; border-top: 1px solid #eef1f6; vertical-align: middle; }
  .db-table td.n, .db-table th.n { text-align: right; }
  .db-table tr[data-link]:hover td { background: #f8fafc; }
  .db-badge { display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 700; white-space: nowrap; }
  .db-badge.gray { background: #f2f4f7; color: #475467; } .db-badge.orange { background: #fff4ed; color: #b93815; }
  .db-badge.green { background: #ecfdf3; color: #067647; } .db-badge.red { background: #fef3f2; color: #b42318; }
  .db-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
  .db-muted { color: #94a3b8; }

  /* 5. locations */
  .db-locs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
  .db-loc { background: #fff; border: 1px solid #e3e8ef; border-radius: 12px; padding: 13px 14px; border-left: 4px solid var(--c); min-width: 0; transition: box-shadow .15s; }
  .db-loc[data-link]:hover { box-shadow: 0 10px 20px -12px rgba(15,31,58,.3); }
  .db-loc .h { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 700; color: #334155; }
  .db-loc .h i { color: var(--c); }
  .db-loc .t { font-size: 24px; font-weight: 800; margin: 4px 0 8px; }
  .db-loc dl { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; margin: 0; }
  .db-loc dt { font-size: 10.5px; font-weight: 650; text-transform: uppercase; letter-spacing: .03em; color: #64748b; }
  .db-loc dd { margin: 0; font-size: 14px; font-weight: 750; }
  @media (max-width: 1399px) { .db-locs { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 767px) { .db-locs { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

  .db-range .btn { font-size: 11.5px; padding: 2px 9px; }

  /* 5. location distribution summary */
  .db-ls { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
  .db-ls-card { background: #fff; border: 1px solid #e3e8ef; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column;
    box-shadow: 0 1px 2px rgba(15,31,58,.04); transition: box-shadow .15s, transform .15s; min-width: 0; }
  .db-ls-card:hover { box-shadow: 0 12px 24px -14px rgba(15,31,58,.3); transform: translateY(-2px); }
  .db-ls-top { display: flex; gap: 12px; align-items: center; padding: 14px 16px 6px; }
  .db-ls-top .ic { width: 42px; height: 42px; border-radius: 11px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
    background: var(--s); color: var(--c); font-size: 17px; }
  .db-ls-top .nm { font-size: 14.5px; font-weight: 750; color: #0f1f3a; }
  .db-ls-top .sub { font-size: 11.5px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .db-ls-top .sub b { color: var(--c); }
  .min-w-0 { min-width: 0; }
  .db-ls-stock { display: flex; align-items: baseline; gap: 8px; padding: 6px 16px 12px; flex-wrap: wrap; }
  .db-ls-stock .v { font-size: 28px; font-weight: 800; letter-spacing: -.5px; line-height: 1.1; color: #0f1f3a; }
  .db-ls-stock .u { font-size: 12.5px; color: #475569; }
  .db-ls-grid { display: grid; grid-template-columns: 1fr 1fr; margin-top: auto; background: #f8fafc; border-top: 1px solid #eef1f6; }
  .db-ls-grid > div { padding: 9px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .db-ls-grid > div:nth-child(odd) { border-right: 1px solid #eef1f6; }
  .db-ls-grid > div:nth-child(-n+2) { border-bottom: 1px solid #eef1f6; }
  .db-ls-grid .k { font-size: 11px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .db-ls-grid .k i { margin-right: 5px; font-size: 10px; color: #94a3b8; }
  .db-ls-grid .n { font-size: 16px; font-weight: 750; color: #0f1f3a; }
  .db-ls-grid .n.warn { color: #b54708; }
  @media (max-width: 1499px) { .db-ls { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 991px) { .db-ls { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 575px) { .db-ls { grid-template-columns: 1fr; } }
  .db-season-table th.grp { text-align: center; border-bottom: 2px solid var(--c, #cbd5e1); }
  .db-season-table tr.on td { background: #f0fdf4; }

  /* ================= Gov Pro dashboard ================= */
  .db { color: #0f1c2d; }
  /* banner: more room, clearer hierarchy */
  .db-banner { padding: 22px 26px; border-radius: 14px; margin-bottom: 22px; }
  .db-banner .eyebrow { color: #e9c46a; letter-spacing: .14em; }
  .db-banner h1 { font-size: 23px; margin: 6px 0 4px; letter-spacing: -.01em; }
  .db-banner p { color: #b9c7d6; font-size: 13px; }
  .db-btn { height: 36px; border-radius: 8px; }
  .db-season { height: 36px; border-radius: 8px; }
  .db-live { height: 36px; border-radius: 8px; }

  /* section titles */
  .db-sec { margin: 8px 0 12px; }
  .db-sec h2 { color: #0b2239; font-size: 12.5px; letter-spacing: .08em; }
  .db-sec span { font-size: 12px; }

  /* key numbers: one clean card style, icon on the right, big number */
  .db-kpis { gap: 14px; margin-bottom: 24px; }
  .db-kpi { position: relative; border: 1px solid #e2e7ed; border-top: 1px solid #e2e7ed; border-radius: 12px; padding: 16px 18px 14px;
    gap: 4px; box-shadow: 0 1px 2px rgba(15,28,45,.04); overflow: hidden; }
  .db-kpi::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: var(--c); opacity: .85; }
  .db-kpi[data-link]:hover { transform: none; box-shadow: 0 10px 22px -14px rgba(15,28,45,.45); border-color: #cfd6df; }
  .db-kpi .h { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #64748b; padding-right: 44px; min-height: 18px; }
  .db-kpi .h i { position: absolute; top: 14px; right: 14px; width: 38px; height: 38px; border-radius: 10px; font-size: 15px; }
  .db-kpi .v { font-size: 30px; font-weight: 800; color: #0b2239; letter-spacing: -.02em; margin-top: 6px; }
  .db-kpi .f { font-size: 12px; color: #64748b; }

  /* boxes */
  .db-box { border-color: #e2e7ed; box-shadow: 0 1px 2px rgba(15,28,45,.04); }
  .db-box-head { padding: 14px 18px; border-bottom-color: #edf0f4; }
  .db-box-head h3 { font-size: 14px; font-weight: 750; color: #0b2239; }
  .db-box-head small { font-size: 12px; }
  .db-box-body { padding: 16px 18px; }
  .db-chart { height: 270px; }
  .db-chart-empty { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
    background: rgba(255,255,255,.88); color: #64748b; font-size: 13px; font-weight: 600; border-radius: 8px; }
  .db-chart-empty i { font-size: 26px; color: #b8c4d1; }
  .db-empty { padding: 40px 8px; font-size: 13px; }

  /* flow */
  .db-node { padding: 14px 12px; border-color: #e2e7ed; }
  .db-node .lbl { font-size: 12.5px; color: #0b2239; }
  .db-node .big { font-size: 24px; color: #0b2239; }
  .db-node .ic { width: 42px; height: 42px; }
  .db-node.muted .ic { background: #eef1f5; color: #64748b; }
  .db-arrow b { background: #fdf6e3; color: #8a5a00; }

  /* things to act on */
  .db-alerts li { padding: 12px 6px; border-radius: 8px; border-bottom-style: solid; border-bottom-color: #f0f2f5; }
  .db-alerts b { font-size: 13.5px; color: #0f1c2d; }
  .db-alerts small { display: block; margin-top: 1px; }

  /* tables in boxes */
  .db-table th { background: #f4f6f8; color: #3b4a5a; font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase;
    padding: 10px 12px; border-bottom: 1px solid #dfe5ec; }
  .db-table td { padding: 10px 12px; border-top-color: #eef1f4; }
  .db-table tbody tr:hover td { background: #f3f8f6; }

  /* location cards */
  .db-ls { gap: 14px; margin-bottom: 24px; }
  .db-ls-card { border-color: #e2e7ed; border-radius: 12px; }
  .db-ls-card:hover { transform: none; box-shadow: 0 10px 22px -14px rgba(15,28,45,.45); }
  .db-ls-top .nm { color: #0b2239; }
  .db-ls-stock .v { color: #0b2239; }
  .db-ls-grid { background: #f8fafb; }
  .db-ls-grid .n { color: #0b2239; }
  .db-ls-grid .n.warn { color: #a86a00; }

  /* dark mode */
  [data-theme="dark"] .db, [data-theme="dark"] .db-kpi .v, [data-theme="dark"] .db-node .big, [data-theme="dark"] .db-node .lbl,
  [data-theme="dark"] .db-ls-top .nm, [data-theme="dark"] .db-ls-stock .v, [data-theme="dark"] .db-ls-grid .n,
  [data-theme="dark"] .db-box-head h3, [data-theme="dark"] .db-sec h2, [data-theme="dark"] .db-alerts b { color: #e6edf5; }
  [data-theme="dark"] .db-kpi, [data-theme="dark"] .db-box, [data-theme="dark"] .db-node, [data-theme="dark"] .db-ls-card { background: #121c2b; border-color: #223044; }
  [data-theme="dark"] .db-box-head, [data-theme="dark"] .db-ls-grid, [data-theme="dark"] .db-ls-grid > div { border-color: #1f2c3f; }
  [data-theme="dark"] .db-ls-grid, [data-theme="dark"] .db-node.muted, [data-theme="dark"] .db-table th { background: #162234; color: #b3c1d1; }
  [data-theme="dark"] .db-table td { border-top-color: #1f2c3f; }
  [data-theme="dark"] .db-chart-empty { background: rgba(18,28,43,.9); }

  /* ================= Clean dashboard (light, one accent: the state's colour) ================= */
  .db { color: var(--ui-ink, #111827); }
  /* header banner: state-colour gradient, gold-to-green line on top, gold department name */
  .db-banner { position: relative; overflow: hidden; color: #fff; border: 0; border-radius: 12px; margin-bottom: 12px;
    padding: 18px 22px 16px; gap: 12px; min-height: 100px;
    background: linear-gradient(120deg, var(--brand, #0b2a5b) 0%, var(--brand-500, #1a4f9c) 100%) !important;
    box-shadow: 0 12px 26px -14px rgba(var(--brand-rgb, 11, 42, 91), .7); }
  .db-banner::before { display: block; content: ""; position: absolute; inset: 0 0 auto 0; height: 3px;
    background: linear-gradient(90deg, #f59e0b 0%, #fbbf24 45%, #16a34a 100%); }
  .db-banner .eyebrow { color: #fbbf24; font-size: 11px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; line-height: 1.2; }
  .db-banner h1 { color: #fff; font-size: 19.5px; font-weight: 800; margin: 7px 0 6px; letter-spacing: -.01em; line-height: 1.2; }
  .db-banner p { color: #d6e0f0; font-size: 12px; line-height: 1.35; }
  .db-actions { gap: 8px; }
  .db-btn { height: 34px; padding: 0 14px; gap: 6px; border-radius: 8px; background: #fff; color: var(--brand-700, #0b2a5b);
    border: 1px solid #fff; font-size: 12.5px; font-weight: 700; }
  .db-btn:hover:not(:disabled) { background: #f1f5f9; }
  .db-btn.ghost { background: transparent; color: #fff; border: 1px solid rgba(255,255,255,.45); }
  .db-btn.ghost:hover { background: rgba(255,255,255,.12); }
  .db-season { height: 32px; border-radius: 8px; background: rgba(255,255,255,.1); color: #fff; border: 1px solid rgba(255,255,255,.35); font-size: 12px; padding: 0 8px; }
  .db-live { height: 34px; padding: 0 14px; border-radius: 8px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.25);
    color: #e8eef8; font-size: 12px; font-weight: 500; }
  .db-live .dot { width: 7px; height: 7px; }
  /* season filter: a slim row under the banner */
  .db-filter { display: flex; justify-content: flex-end; align-items: center; gap: 8px; margin: 0 0 14px; font-size: 12px; color: var(--ui-muted, #64748b); }
  .db-filter label { margin: 0; font-weight: 600; }
  .db-filter select { height: 32px; min-height: 32px !important; width: auto; padding: 0 28px 0 10px; font-size: 12.5px; border-radius: 8px; }
  .db-live b { color: #fff; font-weight: 700; margin-left: 3px; }
  .db-live .dot { background: #22c55e; box-shadow: 0 0 0 3px rgba(34,197,94,.25); }

  .db-sec h2 { color: var(--ui-ink, #111827); font-size: 15px; font-weight: 700; letter-spacing: 0; text-transform: none; }
  .db-sec h2::before { display: none; }
  .db-sec span { color: var(--ui-muted, #6b7280); }

  /* key numbers: white cards, grey label, big dark number, small tinted icon */
  .db-kpi { box-shadow: none; border-radius: 10px; }
  .db-kpi::after { display: none; }
  .db-kpi[data-link]:hover { border-color: var(--ui-border-strong, #d5d9df); box-shadow: 0 4px 14px -8px rgba(17,24,39,.2); }
  .db-kpi .h { text-transform: none; letter-spacing: 0; font-size: 12.5px; font-weight: 500; color: var(--ui-muted, #6b7280); }
  .db-kpi .h i { width: 34px; height: 34px; border-radius: 8px; font-size: 14px; }
  .db-kpi .v { color: var(--ui-ink, #111827); font-weight: 700; font-size: 28px; }

  .db-box, .db-ls-card, .db-node { box-shadow: none; border-radius: 10px; border-color: var(--ui-border, #e6e8ec); }
  .db-box-head h3 { color: var(--ui-ink, #111827); font-weight: 600; }
  .db-node .lbl, .db-node .big, .db-ls-top .nm, .db-ls-stock .v, .db-ls-grid .n { color: var(--ui-ink, #111827); }
  .db-node .big, .db-ls-stock .v { font-weight: 700; }
  .db-node[data-link]:hover, .db-ls-card:hover { border-color: var(--ui-border-strong, #d5d9df); box-shadow: 0 4px 14px -8px rgba(17,24,39,.2); }
  .db-ls-top .ic { border-radius: 8px; }
  .db-ls-grid { background: var(--n-50, #f7f8fa); }
  .db-table th { text-transform: none; letter-spacing: 0; font-size: 12px; font-weight: 600; background: var(--n-50, #f7f8fa); color: var(--n-600, #4b5563); }
  .db-table tbody tr:hover td { background: var(--n-50, #f7f8fa); }
  [data-link]:focus-visible { outline: 3px solid rgba(var(--brand-rgb, 29,78,216), .3); }

  [data-theme="dark"] .db-banner { border-bottom-color: #262d36; }
  [data-theme="dark"] .db-banner h1, [data-theme="dark"] .db-sec h2, [data-theme="dark"] .db-kpi .v { color: #f0f3f6; }
  [data-theme="dark"] .db-kpi, [data-theme="dark"] .db-box, [data-theme="dark"] .db-node, [data-theme="dark"] .db-ls-card { background: #151b23; border-color: #262d36; }
  [data-theme="dark"] .db-ls-grid, [data-theme="dark"] .db-table th, [data-theme="dark"] .db-node.muted { background: #181f28; }
  .db-season option { color: #111827; }

  /* ---- cards styled like the header and buttons ---- */
  .db-sec h2 { font-size: 13px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--brand-700, #0b2a5b); }
  .db-sec h2::before { display: block; content: ""; width: 4px; height: 16px; border-radius: 2px; background: #fbbf24; }

  /* icon tiles: solid colour + white icon (state colour gradient for the normal cards) */
  .db-kpi .h i { background: var(--c) !important; color: #fff !important; box-shadow: 0 6px 12px -6px var(--c);
    background-image: linear-gradient(135deg, rgba(255,255,255,.22), rgba(255,255,255,0)) !important; }
  .db-ls-top .ic, .db-node:not(.muted) .ic {
    background: linear-gradient(120deg, var(--brand, #0b2a5b) 0%, var(--brand-500, #1a4f9c) 100%) !important; color: #fff !important;
    box-shadow: 0 6px 12px -6px rgba(var(--brand-rgb, 11, 42, 91), .7); }
  .db-kpi .v, .db-ls-stock .v, .db-node .big { color: var(--brand-700, #0b2a5b) !important; }

  /* clickable cards: arrow + hover like a button */
  .db-kpi[data-link], .db-ls-card, .db-node[data-link] { transition: transform .15s ease, box-shadow .15s ease, border-color .15s ease; }
  .db-kpi[data-link]::after { display: block; content: "›"; position: absolute; left: auto; right: 16px; bottom: 10px; height: auto;
    background: none; opacity: 1; font-size: 22px; line-height: 1; color: #94a3b8; transition: transform .15s ease, color .15s ease; }
  .db-kpi[data-link]:hover, .db-node[data-link]:hover, .db-ls-card:hover {
    transform: translateY(-2px); border-color: var(--brand-400, #7b98e8) !important;
    box-shadow: 0 12px 24px -14px rgba(var(--brand-rgb, 11, 42, 91), .55) !important; }
  .db-kpi[data-link]:hover::after { color: var(--brand, #0b2a5b); transform: translateX(3px); }
  .db-kpi[data-link]:active, .db-node[data-link]:active { transform: translateY(0); }
  @media (prefers-reduced-motion: reduce) { .db-kpi[data-link]:hover, .db-node[data-link]:hover, .db-ls-card:hover { transform: none; } }

  /* box headings get the same small gold bar as the section titles */
  .db-box-head h3 { display: flex; align-items: center; gap: 8px; font-weight: 700; color: var(--brand-700, #0b2a5b); }
  .db-box-head h3::before { content: ""; width: 3px; height: 14px; border-radius: 2px; background: var(--brand, #0b2a5b); }

  [data-theme="dark"] .db-sec h2, [data-theme="dark"] .db-box-head h3,
  [data-theme="dark"] .db-kpi .v, [data-theme="dark"] .db-ls-stock .v, [data-theme="dark"] .db-node .big { color: #f0f3f6 !important; }

  @media print {
    #page-topbar, .vertical-menu, .db-actions, .rightbar-overlay { display: none !important; }
    .main-content { margin-left: 0 !important; }
    .db-box, .db-kpi, .db-loc, .db-node { break-inside: avoid; box-shadow: none; }
  }
`;

/* ------------------------------------------------------------ chart options */

const FONT = { family: "inherit", size: 11 };
const LEGEND = { position: "bottom", labels: { boxWidth: 10, boxHeight: 10, padding: 12, font: FONT } };
const barOptions = (legend = true) => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: legend ? LEGEND : { display: false } },
  scales: {
    x: { grid: { display: false }, ticks: { font: FONT } },
    y: { beginAtZero: true, ticks: { font: FONT, precision: 0 }, grid: { color: "#eef1f6" } },
  },
});
const doughnutOptions = { responsive: true, maintainAspectRatio: false, cutout: "66%", plugins: { legend: LEGEND } };

const PARTY_LABELS = { DEPT: "Department", RM: "Rice Mill", GD: "Buffer Godown", ML: "MLS Point", MS: "MLS Point", FPS: "Fair Price Shop", FP: "Fair Price Shop" };
// charts: the state's colour in three shades plus two neutrals, so every chart looks related
const palette = () => {
  const s = stateColors(currentState());
  return { main: s.brand, light: s.brand400, pale: s.brand200, dark: s.brand700, grey: "#9ca3af", amber: "#d4a017" };
};
const partyColor = (p) => {
  const c = palette();
  return ({ DEPT: c.grey, RM: c.dark, GD: c.main, ML: c.light, MS: c.light, FPS: c.pale, FP: c.pale })[p] || "#cbd5e1";
};
const partyLabel = (p) => PARTY_LABELS[p] || p || "–";

/* ------------------------------------------------------------ small parts */

function Section({ title, note, children }) {
  return (
    <div className="db-sec">
      <h2>{title}</h2>
      {note && <span>{note}</span>}
      {children}
    </div>
  );
}

function Box({ title, subtitle, actions, children, bodyStyle }) {
  return (
    <div className="db-box db-in">
      <div className="db-box-head">
        <div>
          <h3>{title}</h3>
          {subtitle && <small>{subtitle}</small>}
        </div>
        {actions}
      </div>
      <div className="db-box-body" style={bodyStyle}>{children}</div>
    </div>
  );
}

function Kpi({ icon, color, soft, label, value, foot, link, delay }) {
  return (
    <div className="db-kpi db-in" style={{ "--c": color, "--s": soft, animationDelay: `${delay}ms` }} {...link}>
      <div className="h"><i className={`fa ${icon}`} aria-hidden="true" />{label}</div>
      <div className="v"><Num value={value} /></div>
      <div className="f">{foot}</div>
    </div>
  );
}

const STAGE_ICON = { notissued: "fa-tag", dept: "fa-building", ricemill: "fa-industry", godown: "fa-warehouse", mls: "fa-map-marker-alt", fps: "fa-store" };
const STAGE_LINK = {
  dept: ["/oemtagsassigndept", "AssignDept", "tags"], ricemill: ["/oemtagsassignricemill", "AssignRiceMill", "tags"],
  godown: ["/oemtagsassignfci", "BufferGodown", "tags"], mls: ["/oemtagsassignmls", "MLSPoint", "tags"], fps: ["/oemtagsassignrs", "FairPriceShop", "tags"],
};
// the same brand colour for every location type: the icon tells them apart
const LOC_C = "var(--ui-primary)";
const LOC_S = "var(--ui-primary-soft)";
const LOCATIONS = {
  DEPT: { label: "Department", icon: "fa-building", color: LOC_C, soft: LOC_S, to: "/oemdepartments", perm: "Department", menu: "department" },
  RM: { label: "Rice Mill", icon: "fa-industry", color: LOC_C, soft: LOC_S, to: "/tcsricemills", perm: "RiceMills", menu: "ricemill" },
  GD: { label: "Godown", icon: "fa-warehouse", color: LOC_C, soft: LOC_S, to: "/tcsfci", perm: "FCI", menu: "buffer" },
  ML: { label: "MLS Point", icon: "fa-truck", color: LOC_C, soft: LOC_S, to: "/tcsmls", perm: "MLStore", menu: "mls" },
  FPS: { label: "Fair Price Shop", icon: "fa-store", color: LOC_C, soft: LOC_S, to: "/tcsfps", perm: "RationShop", menu: "fps" },
};
const ALERT_ICON = { danger: "fa-exclamation-circle", warning: "fa-exclamation-triangle", info: "fa-info-circle" };
const DISPATCH_TONE = { Created: "gray", "In Transit": "orange", Received: "green", "Received Short": "red", Cancelled: "gray" };

/* ------------------------------------------------------------ 5. location distribution summary */

// stock = tags held now (counted, so never negative); the other figures follow the season filter
function LocationSummary({ data, season, link }) {
  const [showSeasons, setShowSeasons] = useState(false);
  const rows = data?.locationSummary || Object.keys(LOCATIONS).map((type) => ({ type }));
  const seasonWise = data?.seasonWise || [];
  const types = Object.keys(LOCATIONS);
  const seasonNote = season ? `Movements in ${season}` : "Movements in all seasons";

  return (
    <>
      <Section title="Location distribution summary" note={`Stock = tags there now · ${seasonNote}`}>
        <span className="d-flex gap-2 align-items-center">
          <button type="button" className={`btn btn-sm ${showSeasons ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setShowSeasons((v) => !v)}>
            <i className="fa fa-calendar-alt me-1" aria-hidden="true" />Season-wise
          </button>
          {can("Inventory") && (
            <button type="button" className="btn btn-sm btn-link p-0 fw-semibold" {...link("/oemlocationstock", "Inventory", "inventory")}>
              Location-wise stock <i className="fa fa-arrow-right" aria-hidden="true" />
            </button>
          )}
        </span>
      </Section>

      <div className="db-ls">
        {rows.map((l, i) => {
          const c = LOCATIONS[l.type];
          const pending = (l.pendingIn || 0) + (l.pendingOut || 0);
          return (
            <div key={l.type} className="db-ls-card db-in" style={{ "--c": c.color, "--s": c.soft, animationDelay: `${i * 50}ms` }}>
              <div className="db-ls-top" {...link(c.to, c.perm, c.menu)}>
                <span className="ic"><i className={`fa ${c.icon}`} aria-hidden="true" /></span>
                <div className="min-w-0">
                  <div className="nm">{c.label}</div>
                  <div className="sub" title="Locations holding at least one tag now, of all registered locations">
                    {data ? <><b>{fmt(l.activeLocations)}</b> of {fmt(l.totalLocations)} holding tags · {fmt(l.enabledLocations)} enabled</> : "Loading…"}
                  </div>
                </div>
              </div>
              <div className="db-ls-stock" {...link("/oemrfidstock", "Inventory", "inventory")} title="Tags that are at this type of location now">
                <span className="v"><Num value={data ? l.stock : null} /></span>
                <span className="u">tags in stock now{data && l.boxes ? ` · ${fmt(l.boxes)} box${l.boxes === 1 ? "" : "es"}` : ""}</span>
              </div>
              <div className="db-ls-grid">
                <div title={`Tags unloaded / assigned here (${season || "all seasons"})`}>
                  <span className="k"><i className="fa fa-arrow-down" aria-hidden="true" />Received</span>
                  <span className="n">{data ? fmt(l.received) : "–"}</span>
                </div>
                <div title={`Tags loaded here for the next stage (${season || "all seasons"})`}>
                  <span className="k"><i className="fa fa-arrow-up" aria-hidden="true" />Dispatched</span>
                  <span className="n">{data ? fmt(l.dispatched) : "–"}</span>
                </div>
                <div title="Tags loaded towards this type of location and not unloaded yet (also loads whose destination location was not recorded)">
                  <span className="k"><i className="fa fa-shipping-fast" aria-hidden="true" />On the way in</span>
                  <span className={`n${l.inTransitIn ? " warn" : ""}`}>{data ? fmt(l.inTransitIn) : "–"}</span>
                </div>
                <div title={`Open dispatches: ${fmt(l.pendingIn)} arriving here, ${fmt(l.pendingOut)} being loaded here`}>
                  <span className="k"><i className="fa fa-truck-loading" aria-hidden="true" />Pending trucks</span>
                  <span className={`n${pending ? " warn" : ""}`}>{data ? fmt(pending) : "–"}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {showSeasons && (
        <Box title="Season-wise movements" subtitle="Tags received (in) and dispatched (out) per season and location type"
          actions={<button type="button" className="btn btn-sm btn-light" onClick={() => setShowSeasons(false)}>Hide</button>}
          bodyStyle={{ padding: 0 }}>
          {seasonWise.length === 0 ? (
            <div className="db-empty">{data ? "No movements recorded yet" : "Loading…"}</div>
          ) : (
            <div className="table-responsive">
              <table className="db-table db-season-table">
                <thead>
                  <tr>
                    <th rowSpan={2}>Season</th>
                    {types.map((t) => <th key={t} colSpan={2} className="grp" style={{ "--c": LOCATIONS[t].color }}>{LOCATIONS[t].label}</th>)}
                    <th colSpan={2} className="grp">Total</th>
                  </tr>
                  <tr>
                    {[...types, "ALL"].map((t) => (
                      <React.Fragment key={t}><th className="n">In</th><th className="n">Out</th></React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {seasonWise.map((r) => {
                    const tot = types.reduce((a, t) => ({ in: a.in + r.types[t].received, out: a.out + r.types[t].dispatched }), { in: 0, out: 0 });
                    return (
                      <tr key={r.season} className={season && r.season === season ? "on" : ""}>
                        <td><b>{r.season}</b>{season && r.season === season ? <span className="db-badge green ms-2">selected</span> : null}</td>
                        {types.map((t) => (
                          <React.Fragment key={t}>
                            <td className="n">{r.types[t].received ? fmt(r.types[t].received) : <span className="db-muted">0</span>}</td>
                            <td className="n">{r.types[t].dispatched ? fmt(r.types[t].dispatched) : <span className="db-muted">0</span>}</td>
                          </React.Fragment>
                        ))}
                        <td className="n"><b>{fmt(tot.in)}</b></td>
                        <td className="n"><b>{fmt(tot.out)}</b></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Box>
      )}
    </>
  );
}

/* ------------------------------------------------------------ 6. tag movement */

const MOVE_RANGES = [7, 14, 30];

function TagMovement({ refreshKey }) {
  const [days, setDays] = useState(14);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setError("");
    axios.post(api("tagsHistoryRoutes/getActivitySummary"), { days })
      .then((r) => { if (alive) setData(r.data); })
      .catch((e) => { if (alive) setError(e.response?.data?.message || "Unable to load tag movements"); });
    return () => { alive = false; };
  }, [days, refreshKey]);

  const series = data?.series || [];
  const byParty = data?.byParty || [];
  const recent = data?.recent || [];
  const places = data?.topPlaces || [];

  const range = (
    <span className="btn-group btn-group-sm db-range" role="group" aria-label="Date range">
      {MOVE_RANGES.map((d) => (
        <button key={d} type="button" className={`btn ${d === days ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setDays(d)}>{d}d</button>
      ))}
    </span>
  );
  const placeOptions = {
    ...barOptions(false),
    indexAxis: "y",
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items) => { const p = places[items[0]?.dataIndex] || {}; return `${p.name || p.code || ""}${p.name ? ` (${p.code})` : ""}`; },
          afterTitle: (items) => partyLabel((places[items[0]?.dataIndex] || {}).partyType),
        },
      },
    },
    scales: { x: { beginAtZero: true, ticks: { font: FONT, precision: 0 }, grid: { color: "#eef1f6" } }, y: { grid: { display: false }, ticks: { font: FONT } } },
  };

  return (
    <>
      <Section title="Tag movement" note={error || (data ? `${fmt(data.total)} movements in the last ${days} days` : "Loading…")}>{range}</Section>
      <div className="row">
        <div className="col-xl-8 col-lg-7">
          <Box title="Movements per day" subtitle="Assignments and loads, by day (IST)">
            <div className="db-chart">
              <Bar options={barOptions(false)} data={{
                labels: series.map((d) => fmtDay(d.day)),
                datasets: [{ label: "Movements", data: series.map((d) => d.count), backgroundColor: palette().main, borderRadius: 4, maxBarThickness: 26 }],
              }} />
              {data && !series.some((d) => d.count) && <div className="db-chart-empty"><i className="fa fa-chart-bar" aria-hidden="true" />No movements in the last {days} days</div>}
            </div>
          </Box>
        </div>
        <div className="col-xl-4 col-lg-5">
          <Box title="By destination" subtitle={`Last ${days} days`}>
            <div className="db-chart">
              {byParty.length ? (
                <Doughnut options={doughnutOptions} data={{
                  labels: byParty.map((p) => partyLabel(p.partyType)),
                  datasets: [{ data: byParty.map((p) => p.count), backgroundColor: byParty.map((p) => partyColor(p.partyType)), borderWidth: 0 }],
                }} />
              ) : <div className="db-empty">No movements in this period</div>}
            </div>
          </Box>
        </div>
        <div className="col-xl-4 col-lg-5">
          <Box title="Busiest locations" subtitle={`Top destinations, last ${days} days`}>
            <div className="db-chart">
              {places.length ? (
                <Bar options={placeOptions} data={{
                  labels: places.map((p) => { const n = p.name || p.code || "–"; return n.length > 26 ? `${n.slice(0, 25)}…` : n; }),
                  datasets: [{ label: "Movements", data: places.map((p) => p.count), backgroundColor: places.map((p) => partyColor(p.partyType)), borderRadius: 4, maxBarThickness: 20 }],
                }} />
              ) : <div className="db-empty">No movements in this period</div>}
            </div>
          </Box>
        </div>
        <div className="col-xl-8 col-lg-7">
          <Box title="Recent activity" subtitle="Latest tag movements" bodyStyle={{ padding: 0 }}>
            <div className="table-responsive">
              <table className="db-table">
                <thead><tr><th>Tag box</th><th>Tag</th><th>From</th><th>To</th><th>When</th></tr></thead>
                <tbody>
                  {recent.length === 0 && <tr><td colSpan={5} className="db-muted">{data ? "No tag movements yet" : "Loading…"}</td></tr>}
                  {recent.map((r) => (
                    <tr key={r.SlNo}>
                      <td><b>{r.TagBoxID || "–"}</b></td>
                      <td className="db-mono">{r.InternalID1 || "–"}</td>
                      <td>{partyLabel(r.FromPartyType)} <small className="db-muted">{r.FromName || r.FromCode || ""}</small></td>
                      <td>{partyLabel(r.ToPartyType)} <small className="db-muted">{r.ToName || r.ToCode || ""}</small></td>
                      <td>{r.LoadDateTime ? new Date(r.LoadDateTime).toLocaleString("en-IN") : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Box>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------ 7. registration & packing */

const REG_RANGES = [7, 14, 30, 90];

function RegistrationPacking({ refreshKey }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    axios.get(api("dashboardRoutes/getOperationsSummary"), { params: { days } })
      .then((r) => { if (alive) setData(r.data); })
      .catch(() => { if (alive) setData({ registrations: [], packing: [] }); });
    return () => { alive = false; };
  }, [days, refreshKey]);
  const reg = data?.registrations || [];
  const packing = data?.packing || [];
  const range = (
    <span className="btn-group btn-group-sm db-range" role="group" aria-label="Date range">
      {REG_RANGES.map((d) => (
        <button key={d} type="button" className={`btn ${d === days ? "btn-primary" : "btn-outline-secondary"}`} onClick={() => setDays(d)}>{d}d</button>
      ))}
    </span>
  );
  return (
    <>
      <Section title="Registration & packing" note="New tags, new boxes and boxes sent out">{range}</Section>
      <div className="row">
        <div className="col-xl-7">
          <Box title="Registration trend" subtitle={`Tags and tag boxes created per day, last ${days} days`}>
            <div className="db-chart">
              {reg.some((d) => d.tags || d.boxes) ? (
                <Bar options={barOptions()} data={{
                  labels: reg.map((d) => fmtDay(d.day)),
                  datasets: [
                    { label: "RFID tags", data: reg.map((d) => d.tags), backgroundColor: palette().main, borderRadius: 4, maxBarThickness: 24 },
                    { label: "Tag boxes", data: reg.map((d) => d.boxes), backgroundColor: palette().pale, borderRadius: 4, maxBarThickness: 24 },
                  ],
                }} />
              ) : <div className="db-empty">{data ? "No tags or boxes created in this period" : "Loading…"}</div>}
            </div>
          </Box>
        </div>
        <div className="col-xl-5">
          <Box title="Box packing" subtitle={`Boxes packed and first assigned, last ${packing.length || 8} weeks`}>
            <div className="db-chart">
              {packing.some((w) => w.packed || w.assigned) ? (
                <Bar options={barOptions()} data={{
                  labels: packing.map((w) => fmtDay(w.week)),
                  datasets: [
                    { label: "Packed", data: packing.map((w) => w.packed), backgroundColor: palette().main, borderRadius: 4, maxBarThickness: 24 },
                    { label: "Assigned", data: packing.map((w) => w.assigned), backgroundColor: palette().pale, borderRadius: 4, maxBarThickness: 24 },
                  ],
                }} />
              ) : <div className="db-empty">{data ? "No boxes packed in the last 8 weeks" : "Loading…"}</div>}
            </div>
          </Box>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------ page */

function OEMWelcome() {
  const link = useGo();
  const state = currentState();
  const [season, setSeason] = useState("");
  const [seasons, setSeasons] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => { localStorage.setItem("ADMIN_LOGIN", "YES"); }, []);
  useEffect(() => {
    axios.get(api("masterRoutes/seasons/active")).then((r) => setSeasons(r.data?.seasons || [])).catch(() => setSeasons([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await axios.get(api("dashboardRoutes/getOverview"), { params: { season } });
      setData(r.data);
      setError("");
    } catch (e) {
      setError(e?.response ? e.response.data?.message || "Unable to load the dashboard." : "Could not reach the server. Check that the backend is running.");
    } finally {
      setLoading(false);
      setUpdatedAt(new Date());
    }
  }, [season]);
  useEffect(() => { load(); }, [load]);

  const k = data?.kpis || {};
  const d = data?.dispatch || {};
  const flow = data?.flow || [];
  const alerts = (data?.alerts || []).filter((a) => !a.perm || can(a.perm) || isSuperAdmin());
  const seasonNote = season || "all seasons";

  return (
    <div>
      <style>{styles}</style>
      <div id="layout-wrapper">
        <header id="page-topbar"><TopMenu /></header>
        <SideMenu />
        <div className="main-content">
          <div className="page-content">
            <div className="container-fluid">
              <div className="db">
                {/* ---------- banner ---------- */}
                <div className="db-banner db-in">
                  <div>
                    <div className="eyebrow">{state.dept}</div>
                    <h1>RFID Asset Management – Monitoring Dashboard</h1>
                    <p>Consolidated view of rice mills, buffer godowns, MLS points, fair price shops and RFID tag movement across the distribution chain.</p>
                  </div>
                  <div className="db-actions">
                    <span className="db-live" role="status">
                      <span className="dot" />
                      {updatedAt ? <>Data as of <b>{updatedAt.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</b></> : "Loading…"}
                    </span>
                    <button type="button" className="db-btn ghost" onClick={() => window.print()}>
                      <i className="fa fa-print" aria-hidden="true" />Print
                    </button>
                    <button type="button" className="db-btn" onClick={load} disabled={loading}>
                      <i className={`fa fa-sync-alt${loading ? " db-spin" : ""}`} aria-hidden="true" />Refresh
                    </button>
                  </div>
                </div>

                {/* season filter (moved out of the banner) */}
                <div className="db-filter">
                  <label htmlFor="db-season">Season</label>
                  <select id="db-season" className="form-select form-select-sm" value={season} onChange={(e) => setSeason(e.target.value)}>
                    <option value="">All seasons</option>
                    {seasons.map((s) => <option key={s.SeasonCode} value={s.SeasonCode}>{s.SeasonCode}{s.IsCurrent === "1" ? " (current)" : ""}</option>)}
                  </select>
                </div>

                {error && <div className="db-err" role="alert">{error}</div>}

                {/* ---------- 1. key numbers ---------- */}
                <div className="db-kpis">
                  <Kpi icon="fa-tags" color="var(--ui-primary)" soft="var(--ui-primary-soft)" label="Total RFID tags" value={data ? k.totalTags : null} delay={0}
                    foot={data ? `${fmt(k.activeTags)} active · ${fmt(k.inactive)} inactive` : ""}
                    link={can("Inventory") ? link("/oemrfidstock", "Inventory", "inventory") : link("/oemtagsdata", "TagsData")} />
                  <Kpi icon="fa-route" color="var(--ui-primary)" soft="var(--ui-primary-soft)" label="In circulation" value={data ? k.inCirculation : null} delay={50}
                    foot={data ? `${fmtPct(pct(k.inCirculation, k.totalTags))} of all tags · ${fmt(k.notIssued)} not issued` : ""}
                    link={link("/oemactivecycles", "RFIDLifecycle", "lifecycle")} />
                  <Kpi icon="fa-shipping-fast" color="#b7791f" soft="#fdf6e3" label="In transit now" value={data ? k.inTransit : null} delay={100}
                    foot="Loaded, not unloaded yet" link={link("/oemactivecycles", "RFIDLifecycle", "lifecycle")} />
                  <Kpi icon="fa-truck" color="var(--ui-primary)" soft="var(--ui-primary-soft)" label="Open trucks" value={data ? k.openTrucks : null} delay={150}
                    foot={`Being loaded or on the road · ${seasonNote}`} link={link("/oemdispatches", "Dispatch")} />
                  <Kpi icon="fa-exclamation-triangle" color="#b42318" soft="#fef3f2" label="Short receipts" value={data ? k.shortReceipts : null} delay={200}
                    foot={data ? `${fmt(k.missingTags)} tags did not arrive` : ""} link={link("/oemdispatches", "Dispatch")} />
                  <Kpi icon="fa-clipboard-list" color="#b7791f" soft="#fdf6e3" label="Pending UANs" value={data ? k.pendingUans : null} delay={250}
                    foot={data ? `${fmt(k.pendingBags)} bags waiting for tags` : ""} link={link("/oempendinguans", "PendingUAN", "tags")} />
                </div>

                {/* ---------- 2. flow ---------- */}
                <Section title="Distribution flow" note={`Where the tags are now · ${fmt(k.totalBoxes)} tag boxes`} />
                <div className="db-box db-in">
                  <div className="db-box-body">
                    <div className="db-flow" role="list" aria-label="Distribution flow">
                      <div className="db-node muted" role="listitem" {...link("/oemtagsassigndept", "AssignDept", "tags")}>
                        <div className="ic"><i className={`fa ${STAGE_ICON.notissued}`} aria-hidden="true" /></div>
                        <div className="lbl">Not issued</div>
                        <div className="big"><Num value={data ? k.notIssued : null} /></div>
                        <div className="sub">tags in stock</div>
                      </div>
                      <div className="db-arrow" aria-hidden="true"><i className="fa fa-arrow-right" />assign</div>
                      {flow.map((s, i) => (
                        <React.Fragment key={s.stage}>
                          <div className="db-node" role="listitem" {...link(...(STAGE_LINK[s.stage] || []))}>
                            <div className="ic"><i className={`fa ${STAGE_ICON[s.stage]}`} aria-hidden="true" /></div>
                            <div className="lbl">{s.label}</div>
                            <div className="big"><Num value={s.tags} /></div>
                            <div className="sub">{fmt(s.boxes)} boxes · {fmt(s.locations)} location{s.locations === 1 ? "" : "s"}</div>
                          </div>
                          {i < flow.length - 1 && (
                            <div className="db-arrow" aria-label={s.toNext === null ? "assigned" : `${s.toNext} tags in transit`}>
                              <i className={`fa ${s.toNext === null ? "fa-arrow-right" : "fa-truck"}`} aria-hidden="true" />
                              {s.toNext === null ? "assign" : <><b className={s.toNext ? "" : "zero"}>{fmt(s.toNext)}</b>in transit</>}
                            </div>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                </div>

                {/* ---------- 3. alerts + 4. dispatches ---------- */}
                <div className="row">
                  <div className="col-xl-5">
                    <Box title="Things to act on" subtitle={data ? `${alerts.length} item${alerts.length === 1 ? "" : "s"}` : "Loading…"}>
                      {data && alerts.length === 0 && (
                        <div className="db-ok"><i className="fa fa-check-circle" aria-hidden="true" />Nothing needs attention right now.</div>
                      )}
                      <ul className="db-alerts">
                        {alerts.map((a) => (
                          <li key={a.title} className={a.level} {...link(a.link, a.perm)}>
                            <span className="ic"><i className={`fa ${ALERT_ICON[a.level]}`} aria-hidden="true" /></span>
                            <span><b>{a.title}</b><small>{a.detail}</small></span>
                            {(!a.perm || can(a.perm)) && <i className="fa fa-chevron-right go" aria-hidden="true" />}
                          </li>
                        ))}
                      </ul>
                    </Box>
                  </div>
                  <div className="col-xl-7">
                    <Box title="Dispatches" subtitle={`Our CMR / UAN trucks · ${seasonNote}`}
                      actions={can("Dispatch") && <button type="button" className="btn btn-sm btn-outline-primary" {...link("/oemdispatches", "Dispatch")}>All dispatches</button>}
                      bodyStyle={{ padding: 0 }}>
                      {data && !d.ready ? (
                        <div className="db-empty">Dispatches are not set up yet (run scripts/add-dispatch-tables.mjs).</div>
                      ) : (
                        <>
                          <div className="table-responsive">
                            <table className="db-table">
                              <thead><tr><th>Leg</th><th className="n">Being loaded</th><th className="n">In transit</th><th className="n">Received</th><th className="n">Short</th></tr></thead>
                              <tbody>
                                {(d.legs || []).map((l) => (
                                  <tr key={l.key}>
                                    <td>{l.label}</td>
                                    <td className="n">{fmt(l.created)}</td>
                                    <td className="n">{l.inTransit ? <span className="db-badge orange">{fmt(l.inTransit)}</span> : "0"}</td>
                                    <td className="n">{fmt(l.received)}</td>
                                    <td className="n">{l.short ? <span className="db-badge red">{fmt(l.short)}</span> : "0"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="table-responsive">
                            <table className="db-table">
                              <thead><tr><th>Latest</th><th>From → To</th><th>Vehicle</th><th className="n">Bags / tags</th><th>Status</th></tr></thead>
                              <tbody>
                                {(d.latest || []).length === 0 && <tr><td colSpan={5} className="db-muted">{data ? "No dispatches yet" : "Loading…"}</td></tr>}
                                {(d.latest || []).map((x) => (
                                  <tr key={x.DispatchID} {...link(`/oemdispatch?id=${x.DispatchID}`, "Dispatch")}>
                                    <td><span className="db-mono"><b>{x.DispatchNo}</b></span><div className="db-muted" style={{ fontSize: 11 }}>{fmtClock(x.at)}</div></td>
                                    <td>{x.fromName || x.FromCode} <span className="db-muted">→</span> {x.toName || x.ToCode}</td>
                                    <td>{x.VehicleNo || "–"}</td>
                                    <td className="n">{fmt(x.ExpectedBags)} / {fmt(x.Status === "Received" || x.Status === "Received Short" ? x.TagsReceived : x.TagsLoaded)}</td>
                                    <td><span className={`db-badge ${DISPATCH_TONE[x.Status] || "gray"}`}>{x.Status}</span></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </Box>
                  </div>
                </div>

                {/* ---------- 5. location distribution summary ---------- */}
                <LocationSummary data={data} season={season} link={link} />


                {/* ---------- 6. tag movement ---------- */}
                {can("TagsHistory") && <TagMovement refreshKey={updatedAt} />}

                {/* ---------- 7. registration & packing ---------- */}
                <RegistrationPacking refreshKey={updatedAt} />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default OEMWelcome;
