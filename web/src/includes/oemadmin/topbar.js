import React, { useState, useEffect, useRef } from "react";
import { detectAndStoreLocation } from "../../common/location.js";

// shared IP-location lookup (see the top bar's location pill)
let locationLookup = null;
import ReactDOM from "react-dom/client";
import { Link } from "react-router-dom";
import axios from "axios";
import $ from "jquery";

import { format } from "date-fns";

import IdleMonitor from "./../../common/idelmonitor.js";

import LogoImg from "./../../images/logo-calon.png";
import { useSelectedState, applyStateTheme } from "./../../common/stateConfig.js";

//Datatable Modules
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";

import "./../../assets/css/bootstrap.min.css";
import "./../../assets/css/icons.min.css";
import "./../../assets/css/app.min.css";
import "./../../assets/css/admin-page-theme.css";

import "./../../assets/libs/jquery/jquery.min.js";
import "./../../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "./../../assets/libs/metismenu/metisMenu.min.js";
import "./../../assets/libs/simplebar/simplebar.min.js";
import "./../../assets/libs/node-waves/waves.min.js";
import "./../../assets/libs/apexcharts/apexcharts.min.js";

import "./../../assets/js/pages/dashboard.init.js";
//import './../assets/js/app.js';

// Scoped styles so the top bar matches the rest of the admin pages.
// The header is kept at the theme's standard 70px so the sidebar and page
// content (which are offset by 70px) line up under it.
const topbarStyles = `
  #page-topbar { background: #fff; border-bottom: 1px solid #e4e9f1; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  #page-topbar .navbar-header { height: 70px; padding-right: 20px; }

  /* logo */
  #page-topbar .navbar-brand-box { display: flex; align-items: center; justify-content: center; height: 70px; }
  #page-topbar .navbar-brand-box .logo { display: flex; align-items: center; justify-content: center; line-height: 1; }
  #page-topbar .navbar-brand-box img { height: 52px; width: auto; max-width: 100%; object-fit: contain; }

  /* dark mode */
  [data-theme="dark"] #page-topbar { background: #101a30; border-bottom-color: #26344f; }
  [data-theme="dark"] #page-topbar #vertical-menu-btn,
  [data-theme="dark"] #page-topbar .noti-icon { color: #b8c5df; }
  [data-theme="dark"] #page-topbar #vertical-menu-btn:hover { background: #1b2a4a; color: #fff; }
  [data-theme="dark"] .rm-pill { background: #15203a; border-color: #26344f; color: #c9d4ea; }
  [data-theme="dark"] .rm-pill i { color: #8fb0f0; }
  [data-theme="dark"] .rm-pill .lbl { color: #7f8fb0; }
  [data-theme="dark"] .rm-noti-menu { background: #15203a; border-color: #26344f; box-shadow: 0 12px 32px rgba(0,0,0,.5); }
  [data-theme="dark"] .rm-noti-menu .rm-noti-head { border-bottom-color: #26344f; color: #eaf0fc; }
  [data-theme="dark"] .rm-noti-menu .rm-noti-empty { color: #93a2c4; }
  [data-theme="dark"] .rm-noti-menu .rm-noti-empty i { color: #3a4a6d; }

  [data-theme="dark"] .rm-user-menu { background: #15203a; border-color: #26344f; box-shadow: 0 12px 32px rgba(0,0,0,.5); }
  [data-theme="dark"] .rm-user-menu .rm-user-head { background: #1a2744; border-bottom-color: #26344f; color: #eaf0fc; }
  [data-theme="dark"] .rm-user-btn { color: #c9d4ea; }

  /* menu toggle */
  #page-topbar #vertical-menu-btn { color: #475467; border-radius: 8px; }
  #page-topbar #vertical-menu-btn:hover { background: #f2f5fa; color: #172b4d; }

  /* info pills (user / location) */
  .rm-pill { display: inline-flex; align-items: center; gap: 9px; height: 38px; padding: 0 14px; max-width: 360px;
    border-radius: 10px; background: #f5f7fb; border: 1px solid #e4e9f1; color: #344054; font-size: 12.5px;
    font-weight: 600; white-space: nowrap; }
  .rm-pill i { color: #3157a4; font-size: 17px; flex-shrink: 0; }
  .rm-pill .lbl { color: #8892a6; font-size: 10.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; }
  .rm-pill .val { overflow: hidden; text-overflow: ellipsis; }

  /* notifications */
  #page-topbar .noti-icon { color: #475467; }
  #page-topbar .noti-icon i { font-size: 22px; }
  #page-topbar .noti-icon .badge { font-size: 10px; font-weight: 700; }
  .rm-noti-menu { min-width: 300px; border: 1px solid #e4e9f1; border-radius: 12px; box-shadow: 0 12px 32px rgba(16,24,40,.12); overflow: hidden; }
  .rm-noti-menu .rm-noti-head { padding: 14px 16px; border-bottom: 1px solid #edf0f5; font-size: 14px; font-weight: 700; color: #172b4d; }
  .rm-noti-menu .rm-noti-empty { padding: 26px 16px; text-align: center; color: #8892a6; font-size: 13px; }
  .rm-noti-menu .rm-noti-empty i { display: block; font-size: 28px; color: #c4cbd8; margin-bottom: 6px; }

  /* user button + menu */
  .rm-user-btn { display: flex !important; align-items: center; gap: 10px; }
  .rm-avatar { width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    color: #fff; font-size: 15px; background: linear-gradient(135deg, #192f59, #3157a4); overflow: hidden; flex-shrink: 0; }
  .rm-avatar img { width: 100%; height: 100%; object-fit: cover; }
  .rm-user-meta { text-align: left; line-height: 1.2; }
  .rm-user-meta .n { display: block; font-size: 13px; font-weight: 700; color: #172b4d; }
  .rm-user-meta .r { display: block; font-size: 11px; color: #8892a6; }
  .rm-user-menu { min-width: 230px; border: 1px solid #e4e9f1; border-radius: 12px; box-shadow: 0 12px 32px rgba(16,24,40,.12); padding: 0; overflow: hidden; }
  .rm-user-menu .rm-user-head { display: flex; align-items: center; gap: 12px; padding: 14px 16px; background: #f8fafd; border-bottom: 1px solid #edf0f5; }
  .rm-user-menu .rm-user-head .rm-avatar { width: 42px; height: 42px; font-size: 18px; }
  .rm-user-menu .dropdown-item { padding: 11px 16px; font-size: 13px; font-weight: 600; }
  .rm-api-dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 12px; background: #98a2b3; flex-shrink: 0; }
  .rm-api-dot.up { background: #12b76a; box-shadow: 0 0 0 3px rgba(18,183,106,.18); }
  .rm-api-dot.degraded { background: #f79009; box-shadow: 0 0 0 3px rgba(247,144,9,.2); }
  .rm-api-dot.down { background: #f04438; box-shadow: 0 0 0 3px rgba(240,68,56,.2); }

  /* ---- Modern UI refresh ---- */
  #page-topbar {
    background: rgba(255,255,255,.86) !important;
    backdrop-filter: saturate(180%) blur(10px);
    -webkit-backdrop-filter: saturate(180%) blur(10px);
    border-bottom: 1px solid var(--ui-border, #e6e9f0);
    box-shadow: 0 1px 0 rgba(16,24,40,.02), 0 4px 16px -8px rgba(16,24,40,.08);
  }
  [data-theme="dark"] #page-topbar { background: rgba(14,22,40,.86) !important; }
  #page-topbar .navbar-brand-box { background: transparent !important; border-right: 1px solid var(--ui-border, #e6e9f0); }
  #page-topbar #vertical-menu-btn { width: 40px; height: 40px; padding: 0 !important; margin-left: 10px; border-radius: 10px; }
  .rm-pill { height: 36px; border-radius: 999px; background: var(--ui-page, #f3f5f9); border-color: var(--ui-border, #e6e9f0); font-size: 12.5px; }
  .rm-pill i { color: var(--ui-primary, #2f5bd3); }
  .rm-pill:last-child i { color: var(--ui-accent, #10a37f); }
  .rm-theme-toggle { width: 38px; height: 38px; border-radius: 10px; }
  #page-topbar .noti-icon { width: 40px; height: 40px; padding: 0; border-radius: 10px; display: inline-grid; place-items: center; }
  #page-topbar .noti-icon:hover { background: var(--ui-page, #f3f5f9); }
  .rm-user-btn { padding: 4px 10px 4px 4px !important; border-radius: 999px !important; height: 46px; margin: 12px 0; }
  .rm-user-btn:hover { background: var(--ui-page, #f3f5f9); }
  [data-theme="dark"] .rm-user-btn:hover,
  [data-theme="dark"] #page-topbar .noti-icon:hover { background: #1b2a4a; }
  .rm-avatar { background: linear-gradient(135deg, #1d3a8f, #3b6cf0); box-shadow: 0 0 0 2px #fff, 0 0 0 3px var(--ui-border, #e6e9f0); }
  [data-theme="dark"] .rm-avatar { box-shadow: 0 0 0 2px #131c31, 0 0 0 3px #243150; }

  /* ---- Alignment: one 70px row, everything vertically centred ---- */
  #page-topbar { height: 70px; }
  #page-topbar .navbar-header {
    display: flex; align-items: center; justify-content: space-between;
    height: 70px; min-height: 70px; padding: 0 18px 0 0;
  }
  #page-topbar .navbar-header > .d-flex { height: 100%; align-items: center; gap: 8px; }

  /* brand box = same width as the sidebar so the two line up */
  #page-topbar .navbar-brand-box {
    width: 250px; height: 70px; padding: 0 !important; flex: 0 0 250px;
    display: flex; align-items: center; justify-content: center;
  }
  #page-topbar .navbar-brand-box .logo { flex-direction: column; gap: 1px; text-decoration: none; }
  #page-topbar .navbar-brand-box .logo { gap: 0 !important; }
  #page-topbar .navbar-brand-box img { height: 46px; width: 46px; }
  .rm-brand-title { display: block; color: #0b2a5b; font-size: 13.5px; font-weight: 800; letter-spacing: .01em; line-height: 1.15; white-space: nowrap; }
  .rm-brand-sub { display: block; color: #64748b; font-size: 11px; font-weight: 600; line-height: 1.15; }
  [data-theme="dark"] .rm-brand-title { color: #e6edfb; }
  /* the state picked on the sign-in screen */
  .rm-state-pill { display: inline-block; margin-left: 8px; padding: 2px 8px; border-radius: 999px; background: #eef2ff;
    color: #1e3a8a; font-size: 11px; font-weight: 700; white-space: nowrap; vertical-align: middle; }
  [data-theme="dark"] .rm-state-pill { background: #1e293b; color: #c7d2fe; }
  body.vertical-collpsed .rm-state-pill { display: none; }
  @media (max-width: 575px) { .rm-state-pill { display: none; } }
  [data-theme="dark"] .rm-brand-sub { color: #93a2c4; }
  body.vertical-collpsed #page-topbar .navbar-brand-box { width: 70px; flex-basis: 70px; }
  body.vertical-collpsed .rm-brand-title, body.vertical-collpsed .rm-brand-sub { display: none; }

  #page-topbar #vertical-menu-btn { display: inline-grid; place-items: center; margin-left: 6px; height: 40px; }

  /* right-hand icon buttons: same size, same style */
  .rm-theme-toggle, #page-topbar .noti-icon {
    width: 40px; height: 40px !important; padding: 0 !important; margin: 0;
    display: inline-grid; place-items: center;
    border: 1px solid transparent; border-radius: 10px; background: transparent;
    color: #475467; font-size: 20px; line-height: 1;
  }
  .rm-theme-toggle:hover { background: var(--ui-page, #f3f5f9); }
  [data-theme="dark"] .rm-theme-toggle { color: #b8c5df; }
  #page-topbar .noti-icon .badge { position: absolute; top: 4px; right: 3px; }
  #page-topbar .noti-icon { position: relative; }
  .rm-user-btn { margin: 0 !important; height: 46px !important; }

  /* "Project for" client block */
  .rm-client {
    display: flex; align-items: center; gap: 10px; height: 46px;
    padding: 0 14px 0 0; margin-right: 6px; border-right: 1px solid var(--ui-border, #e6e9f0);
  }
  .rm-client-text { text-align: right; line-height: 1.2; }
  .rm-client-text span { display: block; color: #64748b; font-size: 9.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .rm-client-text strong { display: block; color: #0b2a5b; font-size: 12.5px; font-weight: 750; white-space: nowrap; }
  .rm-client img { height: 40px; width: 40px; object-fit: contain; }
  /* CAL-ON logo sits in a chip the same height as the pills and icon buttons (38px),
     so it lines up with them; the logo image is 500x240, so it is sized by height */
  .rm-client { height: 38px; padding: 0 10px; margin: 0 10px 0 0; border: 1px solid var(--ui-border, #e6e9f0);
    border-right: 1px solid var(--ui-border, #e6e9f0); border-radius: 10px; background: #fff; }
  .rm-client img.rm-client-calon { height: 30px; width: auto; max-width: none; display: block; object-fit: contain; }
  [data-theme="dark"] .rm-client { border-color: #26344f; }
  [data-theme="dark"] .rm-client-text strong { color: #e6edfb; }
  [data-theme="dark"] .rm-client-text span { color: #93a2c4; }

  @media (max-width: 991px) {
    #page-topbar .navbar-brand-box { width: 70px; flex-basis: 70px; }
    .rm-brand-title, .rm-brand-sub { display: none; }
  }

  /* Desktop: the logo block lives at the top of the side menu (sidemenu.js),
     so the top bar starts where the menu ends. */
  @media (min-width: 992px) {
    #page-topbar .navbar-brand-box { display: none !important; }
    #page-topbar .navbar-header { padding-left: 250px; transition: padding-left .2s; }
    body.vertical-collpsed #page-topbar .navbar-header { padding-left: 70px; }
    #page-topbar #vertical-menu-btn { margin-left: 12px; }
  }

  /* ================= Clean ================= */
  #page-topbar {
    background: #ffffff !important;
    backdrop-filter: none; -webkit-backdrop-filter: none;
    border-bottom: 1px solid var(--ui-border, #e6e8ec);
    box-shadow: none;
  }
  [data-theme="dark"] #page-topbar { background: #11161d !important; border-bottom-color: #262d36; }
  .rm-pill { background: transparent; border: 1px solid var(--ui-border, #e6e8ec); border-radius: 8px; height: 34px; font-weight: 500; }
  .rm-pill i { color: var(--n-400, #a3abb6) !important; }
  .rm-pill .lbl { color: var(--n-400, #a3abb6); font-weight: 600; }
  .rm-pill .val { color: var(--ui-text, #374151); }
  [data-theme="dark"] .rm-pill { border-color: #262d36; }
  .rm-avatar { background: var(--brand, #1d4ed8) !important; box-shadow: none !important; }
  .rm-user-meta .n { color: var(--ui-ink, #111827); font-weight: 600; }
  .rm-client { border-radius: 8px; }
  .rm-client-text strong, .rm-brand-title { color: var(--ui-ink, #111827); }
  .rm-state-pill { background: var(--ui-primary-soft, #e8edfb); color: var(--ui-primary-700, #143497); }
  #page-topbar #vertical-menu-btn, .rm-theme-toggle, #page-topbar .noti-icon { color: var(--n-500, #6b7280); }
  #page-topbar #vertical-menu-btn:hover, .rm-theme-toggle:hover, #page-topbar .noti-icon:hover,
  .rm-user-btn:hover { background: var(--n-100, #f1f3f5) !important; }
  [data-theme="dark"] #page-topbar #vertical-menu-btn:hover,
  [data-theme="dark"] .rm-theme-toggle:hover,
  [data-theme="dark"] #page-topbar .noti-icon:hover,
  [data-theme="dark"] .rm-user-btn:hover { background: #1a212b !important; }
  .rm-user-menu .rm-user-head { background: var(--n-50, #f7f8fa); }
  [data-theme="dark"] .rm-user-menu .rm-user-head { background: #181f28; }
  /* user / location cards: icon tile in the state colour, small label over the value */
  .rm-info-card { height: 46px !important; padding: 0 14px 0 6px !important; gap: 10px !important; border-radius: 10px !important;
    background: #f8fafc !important; border: 1px solid var(--ui-border, #e6e8ec) !important; max-width: 320px;
    box-shadow: 0 1px 2px rgba(17,24,39,.04); transition: border-color .15s ease, box-shadow .15s ease; }
  .rm-info-card:hover { border-color: var(--brand-400, #7b98e8) !important; box-shadow: 0 6px 14px -10px rgba(var(--brand-rgb, 11, 42, 91), .5); }
  .rm-info-card > i { width: 34px; height: 34px; border-radius: 8px; display: inline-grid; place-items: center; font-size: 18px !important;
    color: #fff !important; background: linear-gradient(120deg, var(--brand, #0b2a5b) 0%, var(--brand-500, #1a4f9c) 100%);
    box-shadow: 0 6px 12px -6px rgba(var(--brand-rgb, 11, 42, 91), .7); }
  .rm-info-text { display: flex; flex-direction: column; justify-content: center; min-width: 0; line-height: 1.2; }
  .rm-info-card .lbl { font-size: 10px !important; font-weight: 700 !important; letter-spacing: .08em; text-transform: uppercase; color: #94a3b8 !important; }
  .rm-info-card .val { font-size: 13px; font-weight: 700; color: var(--brand-700, #0b2a5b) !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  [data-theme="dark"] .rm-info-card { background: #151b23 !important; border-color: #262d36 !important; }
  [data-theme="dark"] .rm-info-card .val { color: #f0f3f6 !important; }

  /* today's date next to the user pills */
  .rm-today { font-size: 12.5px; color: var(--ui-muted, #6b7280); white-space: nowrap; }
  .rm-today b { color: var(--ui-text, #374151); font-weight: 600; }
  [data-theme="dark"] .rm-today b { color: #c9d1d9; }
`;

function TopBar() {
  const selState = useSelectedState();
  // light / dark mode (saved in the browser, applied on <html data-theme="...">)
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("THEME") || "light"; } catch (e) { return "light"; }
  });
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-bs-theme", theme);
    try { localStorage.setItem("THEME", theme); } catch (e) { /* storage blocked */ }
  }, [theme]);

  // the selected state's colour drives the whole theme (gov-pro.css); this also covers a
  // state change made in another browser tab
  useEffect(() => { applyStateTheme(selState); }, [selState]);

  useEffect(() => {
    const favicon = document.querySelector("link[rel~='icon']");
    if (favicon) {
      favicon.href = LogoImg;
    } else {
      const link = document.createElement("link");
      link.rel = "icon";
      link.href = LogoImg;
      document.head.appendChild(link);
    }
  }, []);

  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");

  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");

  const userLogged = localStorage.getItem("USER_USERNAME");
  const userRoleLogged = localStorage.getItem("USER_ROLE");

  const [photoFailed, setPhotoFailed] = useState(false);

  // "checking" | "up" | "degraded" (server up, database down) | "down"
  const [apiStatus, setApiStatus] = useState("checking");
  useEffect(() => {
    let alive = true;
    const check = () =>
      axios
        .get(`http://${API_HOST}:${API_PORT}/health`, { timeout: 8000, silentProgress: true, skipErrorLog: true })
        .then((r) => { if (alive) setApiStatus(r.data?.database === "up" ? "up" : "degraded"); })
        .catch((e) => { if (alive) setApiStatus(e.response ? "degraded" : "down"); });
    check();
    const timer = setInterval(check, 30000);
    return () => { alive = false; clearInterval(timer); };
  }, [API_HOST, API_PORT]);

  const clientPhoto = localStorage.getItem("USER_PHOTO");
  let CLIENT_CLIENTID = localStorage.getItem("USER_CLIENTID")
    ? localStorage.getItem("USER_CLIENTID")
    : "";
  let CLIENT_ADMINID = localStorage.getItem("USER_ADMINID")
    ? localStorage.getItem("USER_ADMINID")
    : "";

  // Live location (city, state) saved at login from the user's IP
  const readStoredLocation = () =>
    [localStorage.getItem("USER_CITY"), localStorage.getItem("USER_STATE")]
      .filter((v) => v && v !== "undefined" && v !== "null")
      .join(", ");
  const [locationText, setLocationText] = useState(readStoredLocation);
  const [locationChecking, setLocationChecking] = useState(false);

  // Nothing saved (e.g. the quick sign-in skipped the lookup, or the lookup
  // failed at login): look it up here, once per browser session.
  useEffect(() => {
    if (locationText) return undefined;
    let active = true;
    const run = async () => {
      // one lookup shared by every page's top bar (survives page changes)
      if (!locationLookup) {
        if (sessionStorage.getItem("LOCATION_TRIED") === "1") return;
        sessionStorage.setItem("LOCATION_TRIED", "1");
        locationLookup = detectAndStoreLocation();
      }
      setLocationChecking(true);
      await locationLookup;
      if (!active) return;
      setLocationText(readStoredLocation());
      setLocationChecking(false);
    };
    run();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const CLIENT_COMPANYNAME =
    locationText || (locationChecking ? "Detecting location..." : "Location unavailable");

  // ---- header helpers (must stay BELOW the localStorage reads above) ----

  // treat missing / "undefined" / "null" values as empty
  const clean = (v) => (v && v !== "undefined" && v !== "null" ? v : "");

  // Exactly who is logged in, shown in the header pill.
  //   SuperAdmin  ->  Administrator [ SuperAdmin ]
  //   any role    ->  <their user id> [ <their role> ]   e.g. CU26030007 [ Branch Manager ]
  const userText =
    clean(userRoleLogged) === "SuperAdmin"
      ? "Administrator [ SuperAdmin ]"
      : `${clean(userLogged)} [ ${clean(userRoleLogged)} ]`;

  let DATE_FORMAT = localStorage.getItem("DATE_FORMAT");

  const clientPhotoType = localStorage.getItem("USER_PHOTOTYPE");
  let clientPhotoPath = "";
  if (clientPhotoType === "SuperAdmin") {
    clientPhotoPath = "";
  } else {
    clientPhotoPath = "admin";
  }

  // show the photo only when there is a usable one
  const showPhoto = !(
    userRoleLogged === "SuperAdmin" ||
    photoFailed ||
    !clientPhoto ||
    clientPhoto === "undefined" ||
    clientPhoto === "null"
  );

  const myButton = useRef();

  const handleClick = (e) => {
    e.preventDefault();
    $("body").toggleClass("sidebar-enable"); //,
    992 <= $(window).width()
      ? $("body").toggleClass("vertical-collpsed")
      : $("body").removeClass("vertical-collpsed");
  };

  // avatar: photo when available, otherwise the user icon
  const avatar = (
    <span className="rm-avatar">
      {showPhoto ? (
        <img
          src={`http://${API_HOST}:${API_PORT}/${clientPhotoPath}/${clientPhoto}`}
          onError={() => setPhotoFailed(true)}
          alt="Avatar"
        />
      ) : (
        <i className="fa fa-user-tie"></i>
      )}
    </span>
  );

  //<IdleMonitor/>
  return (
    <div>
      <style>{topbarStyles}</style>

      <div className="navbar-header">
        <div className="d-flex align-items-center">
          {/* ---------- Logo ---------- */}
          <div className="navbar-brand-box">
            {/* one logo only: the theme's logo-dark / logo-light pair
                rendered two copies side by side */}
            <Link to="/oemwelcome" className="logo">
              <img src={selState.logo} alt={`${selState.dept} logo`} />
              <span className="rm-brand-title">RFID Asset Management</span>
              <span className="rm-state-pill" title={selState.dept}>{selState.name}</span>
            </Link>
          </div>

          {/* ---------- Menu toggle ---------- */}
          <button
            type="button"
            ref={myButton}
            onClick={handleClick}
            className="btn btn-sm px-3 font-size-16 header-item waves-effect"
            id="vertical-menu-btn"
            title="Toggle menu"
          >
            <i className="fa fa-fw fa-bars"></i>
          </button>

          {/* ---------- Who is logged in + where ---------- */}
          <div className="d-none d-lg-flex align-items-center flex-nowrap gap-2 ms-2">
            <div className="rm-pill rm-info-card" title={userText}>
              <i className="bx bx-user-pin"></i>
              <span className="rm-info-text">
                <span className="lbl">Logged in as</span>
                <span className="val">{userText}</span>
              </span>
            </div>

            <div className="rm-pill rm-info-card" title={CLIENT_COMPANYNAME}>
              <i className="bx bx-map"></i>
              <span className="rm-info-text">
                <span className="lbl">Location</span>
                <span className="val">{CLIENT_COMPANYNAME}</span>
              </span>
            </div>
          </div>
          <span className="rm-today d-none d-xxl-inline ms-3">
            <b>{format(new Date(), "EEE, dd MMM yyyy")}</b>
          </span>
        </div>

        <div className="d-flex align-items-center">
          {/* ---------- CAL-ON logo (small) ---------- */}
          <div className="rm-client d-none d-md-flex">
            <img src={LogoImg} alt="CAL-ON" className="rm-client-calon" />
          </div>

          {/* ---------- API status (GET /health every 30 s) ---------- */}
          <span
            className={`rm-api-dot ${apiStatus}`}
            title={
              apiStatus === "up" ? "Server online" :
              apiStatus === "degraded" ? "Server online, database not reachable" :
              apiStatus === "down" ? "Server not reachable" : "Checking server…"
            }
            role="status"
            aria-label={`API status: ${apiStatus}`}
          ></span>

          {/* ---------- Light / dark switch ---------- */}
          <button
            type="button"
            className="rm-theme-toggle me-2"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label="Toggle dark mode"
          >
            <i className={theme === "dark" ? "bx bx-sun" : "bx bx-moon"}></i>
          </button>

          {/* ---------- Notifications ---------- */}
          <div className="dropdown d-inline-block">
            <button
              type="button"
              className="btn header-item noti-icon waves-effect"
              id="page-header-notifications-dropdown"
              data-bs-toggle="dropdown"
              aria-haspopup="true"
              aria-expanded="false"
            >
              <i className="bx bx-bell"></i>
            </button>
            <div
              className="dropdown-menu dropdown-menu-lg dropdown-menu-end p-0 rm-noti-menu"
              aria-labelledby="page-header-notifications-dropdown"
            >
              <div className="rm-noti-head">Notifications</div>
                <div className="rm-noti-empty">
                  <i className="bx bx-bell-off"></i>
                  No new notifications
                </div>
            </div>
          </div>

          {/* ---------- User menu ---------- */}
          <div className="dropdown d-inline-block ms-1">
            <button
              type="button"
              className="btn header-item waves-effect rm-user-btn"
              id="page-header-user-dropdown"
              data-bs-toggle="dropdown"
              aria-haspopup="true"
              aria-expanded="false"
            >
              {avatar}
              <span className="rm-user-meta d-none d-xl-block">
                <span className="n">{clean(userLogged) || "User"}</span>
                <span className="r">{clean(userRoleLogged)}</span>
              </span>
              <i className="mdi mdi-chevron-down d-none d-xl-inline-block"></i>
            </button>
            <div className="dropdown-menu dropdown-menu-end rm-user-menu">
              <div className="rm-user-head">
                {avatar}
                <div className="rm-user-meta">
                  <span className="n">{clean(userLogged) || "User"}</span>
                  <span className="r">Role : {clean(userRoleLogged)}</span>
                </div>
              </div>

              {localStorage.getItem("ENTITY_TYPE") ? (
                <Link to="/entitypassword" className="dropdown-item">
                  <i className="bx bx-lock-alt font-size-16 align-middle me-2"></i>
                  <span>Change password</span>
                </Link>
              ) : (
                <Link to="/oemprofile" className="dropdown-item">
                  <i className="bx bx-user font-size-16 align-middle me-2"></i>
                  <span>My Profile</span>
                </Link>
              )}

              <Link to="/oemlogout" className="dropdown-item text-danger">
                <i className="bx bx-power-off font-size-16 align-middle me-2 text-danger"></i>
                <span key="t-logout">Logout</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default TopBar;