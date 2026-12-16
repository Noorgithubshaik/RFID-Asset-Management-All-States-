import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { can, isSuperAdmin, isEntityUser, getEntitySession, loadEntityPermissions } from "./../../common/permissions.js";
import "./../../assets/css/admin-page-theme.css";
import { useSelectedState } from "./../../common/stateConfig.js";

/**
 * Side navigation styled to match the OEMWelcome dashboard:
 * navy/blue accents, softer hover states, clear active links.
 * Existing routes and role-based visibility rules are preserved.
 */
const sideMenuStyles = `
  /* ---- Clean light navigation: neutral greys, blue only for the selected item ---- */
  /* Desktop: the menu runs the full height of the window and carries the
     logo block at the top; the top bar starts to the right of it. */
  .vertical-menu {
    position: fixed !important;
    top: 0 !important;
    bottom: 0;
    z-index: 1005 !important;
    width: 250px !important;
    height: auto !important;
    display: flex;
    flex-direction: column;
    background: #ffffff !important;
    border-right: 1px solid #e6e9f0;
    box-shadow: none;
  }
  .vertical-menu > [data-simplebar] { flex: 1 1 auto; min-height: 0; height: auto !important; }

  .rm-side-brand {
    flex: 0 0 auto;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 4px; padding: 16px 12px 14px;
    border-bottom: 1px solid #e6e9f0;
    text-align: center; text-decoration: none !important;
  }
  /* government logo: big */
  .rm-side-brand img { height: 76px; width: 76px; max-width: 100%; object-fit: contain; }
  .rm-side-brand .t { display: block; margin-top: 4px; color: #0b2a5b; font-size: 15px; font-weight: 800; line-height: 1.2; white-space: nowrap; }
  .rm-side-brand .s { display: block; color: #64748b; font-size: 10.5px; font-weight: 600; line-height: 1.25; }
  [data-theme="dark"] .rm-side-brand { border-bottom-color: #1e293b; }
  [data-theme="dark"] .rm-side-brand .t { color: #e6edfb; }
  [data-theme="dark"] .rm-side-brand .s { color: #93a2c4; }

  /* icon-only (collapsed) menu: logo only */
  body.vertical-collpsed .rm-side-brand { padding: 12px 6px; }
  body.vertical-collpsed .rm-side-brand img { height: 40px; width: 40px; }
  body.vertical-collpsed .rm-side-brand .t,
  body.vertical-collpsed .rm-side-brand .s { display: none; }

  /* phones / tablets: menu slides in below the top bar, logo stays in the top bar */
  @media (max-width: 991px) {
    .vertical-menu { top: 70px !important; z-index: 1002 !important; }
    .rm-side-brand { display: none; }
    /* hidden until the menu button adds "sidebar-enable" to <body>; the
       display:flex above would otherwise keep it open on every screen size */
    .vertical-menu { display: none; }
    body.sidebar-enable .vertical-menu { display: flex; }
  }
  #sidebar-menu { padding: 16px 12px 28px; }
  #sidebar-menu .menu-title {
    padding: 8px 14px 10px;
    color: #94a3b8 !important;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: .14em;
    text-transform: uppercase;
  }
  #side-menu { padding: 0; margin: 0; }
  #side-menu > li { margin: 2px 0; }
  #side-menu a.mennnu {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 42px;
    padding: 9px 14px;
    border-radius: 9px;
    color: #334155 !important;
    font-size: 13.5px;
    font-weight: 550;
    text-decoration: none;
    transition: color .15s ease, background .15s ease;
  }
  #side-menu a.mennnu > i {
    width: 20px;
    min-width: 20px;
    text-align: center;
    color: #64748b !important;
    font-size: 18px;
    transition: color .15s ease;
  }
  #side-menu a.mennnu span { color: inherit !important; }
  #side-menu a.mennnu > span { flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #side-menu a.has-arrow > span { padding-right: 16px; }
  /* section titles between the groups */
  #side-menu > li.menu-title:not(:first-child) { margin-top: 14px; padding-top: 12px; border-top: 1px solid #eef1f5; }
  [data-theme="dark"] #side-menu > li.menu-title:not(:first-child) { border-top-color: #1e293b; }

  /* app.min.css forces a grey box (#2a3042 !important) on every item; clear it */
  #side-menu .menu-title,
  #side-menu a.mennnu { background-color: transparent !important; }

  #side-menu a.mennnu:hover {
    color: #0f172a !important;
    background-color: #f1f5f9 !important;
  }
  #side-menu a.mennnu:hover > i { color: #0f172a !important; }

  /* open group: just darker text, no colour */
  #side-menu > li > a.has-arrow.active {
    color: #0f172a !important;
    background: #f1f5f9 !important;
    box-shadow: none;
  }
  #side-menu > li > a.has-arrow.active > i { color: #0f172a !important; }

  /* selected page: the only blue element in the menu */
  /* same navy gradient + gold accent as the dashboard banner */
  #side-menu > li > a.mennnu.active:not(.has-arrow) {
    color: #ffffff !important;
    background: linear-gradient(120deg, #0b2a5b 0%, #123d7e 60%, #1a4f9c 100%) !important;
    box-shadow: inset 3px 0 0 #fbbf24, 0 6px 14px -6px rgba(11, 42, 91, .55);
  }
  #side-menu > li > a.mennnu.active:not(.has-arrow) > i { color: #ffffff !important; }

  #side-menu a.has-arrow::after { right: 15px; border-color: #94a3b8 !important; }
  #side-menu > li > a.has-arrow.active::after { border-color: #0f172a !important; }

  /* sub menu */
  #side-menu .sub-menu {
    padding: 4px 0 4px 12px;
    margin: 2px 0 6px 23px;
    border-left: 1px solid #e2e8f0;
    background: transparent !important;
  }
  #side-menu .sub-menu li { margin: 2px 0; }
  #side-menu .sub-menu a.mennnu {
    min-height: 34px;
    padding: 7px 12px;
    border-radius: 8px;
    color: #475569 !important;
    font-size: 12.8px;
    font-weight: 500;
  }
  #side-menu .sub-menu a.mennnu::before {
    content: "";
    width: 6px;
    height: 6px;
    flex: 0 0 6px;
    border-radius: 50%;
    background: #cbd5e1;
    transition: background .15s ease;
  }
  #side-menu .sub-menu a.mennnu:hover {
    color: #0f172a !important;
    background: #f1f5f9 !important;
  }
  /* selected sub page: same navy gradient + gold accent as a selected main item */
  #side-menu .sub-menu a.mennnu.active,
  #side-menu .sub-menu a.mennnu.active:hover {
    color: #ffffff !important;
    background: linear-gradient(120deg, #0b2a5b 0%, #123d7e 60%, #1a4f9c 100%) !important;
    box-shadow: inset 3px 0 0 #fbbf24, 0 6px 14px -6px rgba(11, 42, 91, .55);
    font-weight: 650;
  }
  #side-menu .sub-menu a.mennnu.active::before { background: #fbbf24; }

  /* collapsed (icon-only) sidebar from the Skote template */
  body.vertical-collpsed .vertical-menu { width: 70px !important; }
  body.vertical-collpsed .vertical-menu #sidebar-menu > ul > li:hover > a {
    background: #f1f5f9 !important;
    color: #0f172a !important;
  }
  body.vertical-collpsed .vertical-menu #sidebar-menu > ul > li > ul {
    background: #ffffff !important;
    border: 1px solid #e6e9f0;
    border-radius: 0 10px 10px 0;
    box-shadow: 6px 8px 24px rgba(15, 23, 42, .12);
  }
  body.vertical-collpsed #sidebar-menu .menu-title { display: none; }

  /* dark mode keeps a dark sidebar */
  [data-theme="dark"] .vertical-menu { background: #0f172a !important; border-right-color: #1e293b; }
  [data-theme="dark"] #side-menu a.mennnu { color: #cbd5e1 !important; }
  [data-theme="dark"] #side-menu a.mennnu > i { color: #94a3b8 !important; }
  [data-theme="dark"] #side-menu a.mennnu:hover,
  [data-theme="dark"] #side-menu > li > a.has-arrow.active { background: #1e293b !important; color: #fff !important; }
  [data-theme="dark"] #side-menu .sub-menu { border-left-color: #1e293b; }
  [data-theme="dark"] #side-menu .sub-menu a.mennnu.active,
  [data-theme="dark"] #side-menu .sub-menu a.mennnu.active:hover {
    background: linear-gradient(120deg, #0b2a5b 0%, #123d7e 60%, #1a4f9c 100%) !important;
    color: #ffffff !important;
  }

  @media (max-width: 991px) {
    #sidebar-menu { padding-left: 10px; padding-right: 10px; }
  }

  /* ================= Classic: white menu, big centred logo, gradient pill + gold edge for the selected page ================= */
  .vertical-menu { background: #ffffff !important; border-right: 1px solid var(--ui-border, #e6e8ec); box-shadow: none; }

  /* brand block: big logo centred, name under it */
  .rm-side-brand { flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 6px !important;
    padding: 18px 12px 16px !important; text-align: center !important; border-bottom: 1px solid var(--ui-border, #e6e8ec); }
  .rm-side-brand img { height: 80px !important; width: 80px !important; object-fit: contain; }
  .rm-side-brand-text { display: flex; flex-direction: column; align-items: center; gap: 3px; margin-top: 4px; }
  .rm-side-brand .t { margin: 0 !important; color: var(--brand-700, #0b2a5b); font-size: 15.5px; font-weight: 800; letter-spacing: -.01em; white-space: nowrap; }
  .rm-side-brand .s { color: var(--ui-muted, #64748b); font-size: 11px; font-weight: 600; line-height: 1.3; max-width: 226px; }
  body.vertical-collpsed .rm-side-brand-text { display: none; }
  body.vertical-collpsed .rm-side-brand { padding: 12px 6px !important; }
  body.vertical-collpsed .rm-side-brand img { height: 40px !important; width: 40px !important; }

  #sidebar-menu { padding: 16px 12px 28px; }
  #sidebar-menu .menu-title { color: #94a3b8 !important; font-size: 11px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; padding: 6px 14px 10px; }
  #side-menu > li.menu-title:not(:first-child) { border-top: 0; margin-top: 10px; padding-top: 10px; }
  #side-menu > li { margin: 3px 0; }

  #side-menu a.mennnu { color: #334155 !important; font-weight: 600; font-size: 14px; min-height: 44px;
    border-radius: 10px; gap: 12px; padding: 10px 14px; }
  #side-menu a.mennnu > i { color: #475569 !important; font-size: 19px; }
  #side-menu a.has-arrow > span { padding-right: 14px; }
  #side-menu a.has-arrow::after { right: 14px; border-color: #64748b !important; }
  #side-menu a.mennnu:hover { color: #0f172a !important; background-color: #f1f5f9 !important; }
  #side-menu a.mennnu:hover > i { color: #0f172a !important; }

  /* open group: darker text, soft background */
  #side-menu > li > a.has-arrow.active { color: #0f172a !important; background: #f1f5f9 !important; box-shadow: none; }
  #side-menu > li > a.has-arrow.active > i { color: var(--brand, #0b2a5b) !important; }
  #side-menu > li > a.has-arrow.active::after { border-color: #0f172a !important; }

  /* selected page: state-colour gradient pill with a gold left edge */
  #side-menu > li > a.mennnu.active:not(.has-arrow),
  #side-menu .sub-menu a.mennnu.active,
  #side-menu .sub-menu a.mennnu.active:hover {
    color: #ffffff !important;
    background: linear-gradient(120deg, var(--brand, #0b2a5b) 0%, var(--brand-500, #1a4f9c) 100%) !important;
    box-shadow: inset 4px 0 0 #fbbf24, 0 8px 16px -8px rgba(var(--brand-rgb, 11, 42, 91), .65);
    font-weight: 650;
  }
  #side-menu > li > a.mennnu.active:not(.has-arrow) > i { color: #ffffff !important; }

  #side-menu .sub-menu { border-left: 1px solid #e2e8f0; margin: 2px 0 6px 24px; padding: 2px 0 2px 10px; }
  #side-menu .sub-menu a.mennnu { color: #475569 !important; font-size: 13px; font-weight: 500; min-height: 36px; padding: 8px 12px; }
  #side-menu .sub-menu a.mennnu::before { display: block; background: #cbd5e1; }
  #side-menu .sub-menu a.mennnu.active::before { background: #fbbf24; }

  /* icon-only menu: light fly-out */
  body.vertical-collpsed .vertical-menu #sidebar-menu > ul > li:hover > a { background: var(--n-100, #f1f3f5) !important; color: var(--ui-ink, #111827) !important; }
  body.vertical-collpsed .vertical-menu #sidebar-menu > ul > li > ul {
    background: #ffffff !important; border: 1px solid var(--ui-border, #e6e8ec); border-radius: 0 8px 8px 0; box-shadow: 0 8px 24px -8px rgba(17,24,39,.18);
  }

  /* dark mode */
  [data-theme="dark"] .vertical-menu { background: #11161d !important; border-right-color: #262d36; }
  [data-theme="dark"] .rm-side-brand { border-bottom-color: #262d36; }
  [data-theme="dark"] #side-menu a.mennnu, [data-theme="dark"] #side-menu .sub-menu a.mennnu { color: #b1bac4 !important; }
  [data-theme="dark"] #side-menu a.mennnu:hover { background-color: #1a212b !important; color: #f0f3f6 !important; }
  [data-theme="dark"] #side-menu > li > a.has-arrow.active { background: transparent !important; color: #f0f3f6 !important; }
  [data-theme="dark"] #side-menu > li > a.mennnu.active:not(.has-arrow),
  [data-theme="dark"] #side-menu .sub-menu a.mennnu.active,
  [data-theme="dark"] #side-menu .sub-menu a.mennnu.active:hover {
    background: linear-gradient(120deg, var(--brand, #0b2a5b) 0%, var(--brand-500, #1a4f9c) 100%) !important; color: #ffffff !important; }
  [data-theme="dark"] .rm-side-brand .t { color: #f0f3f6; }
  [data-theme="dark"] #side-menu > li > a.has-arrow.active { background: #1a212b !important; }
  [data-theme="dark"] #side-menu .sub-menu { border-left-color: #262d36; }
  [data-theme="dark"] body.vertical-collpsed .vertical-menu #sidebar-menu > ul > li > ul { background: #151b23 !important; border-color: #262d36; }
`;

function SideMenu() {
  const location = useLocation();
  const state = useSelectedState();
  const [openMenu, setOpenMenu] = useState(
    () => localStorage.getItem("OPEN_MENU") || ""
  );

  const openOnly = (key) => {
    const nextKey = openMenu === key ? "" : key;
    localStorage.setItem("OPEN_MENU", nextKey);
    setOpenMenu(nextKey);
  };

  // phones / tablets: close the slide-in menu after moving to another page,
  // so the new page is not hidden behind it (desktop keeps its own state)
  useEffect(() => {
    if (window.innerWidth < 992) {
      document.body.classList.remove("sidebar-enable");
    }
  }, [location.pathname]);

  // supply chain users: pick up permission changes made by SuperAdmin
  // (at most once a minute, whatever page they are on)
  const [, setPermTick] = useState(0);
  useEffect(() => {
    if (!isEntityUser()) return undefined;
    const last = Number(localStorage.getItem("ENTITY_PERM_AT") || 0);
    if (Date.now() - last < 60000) return undefined;
    let alive = true;
    localStorage.setItem("ENTITY_PERM_AT", String(Date.now()));
    loadEntityPermissions(getEntitySession().type, localStorage.getItem("API_HOST"), localStorage.getItem("API_PORT"))
      .then(() => { if (alive) setPermTick((t) => t + 1); });
    return () => { alive = false; };
  }, [location.pathname]);

  const subMenuClass = (key) =>
    openMenu === key ? "sub-menu mm-collapse mm-show" : "sub-menu mm-collapse";

  const isActive = (paths) => paths.includes(location.pathname);
  const linkClass = (paths) =>
    `mennnu${isActive(paths) ? " active" : ""}`;

  const superAdmin = isSuperAdmin();

  const showUsers = can("Users");
  const showDepartments = can("Department");
  const showRiceMills = can("RiceMills");
  const showBuffer = can("FCI");
  const showMLS = can("MLStore");
  const showFPS = can("RationShop");

  const showGenerateQR = can("GenerateSerial");
  const showCMR = can("CMRTransactions");
  const showAssignDept = can("AssignDept");
  const showAssignRM = can("AssignRiceMill");
  const showTagBuffer = can("BufferGodown");
  const showTagMLS = can("MLSPoint");
  const showTagFPS = can("FairPriceShop");
  const showTagsHistory = can("TagsHistory");
  const showPendingUan = can("PendingUAN");
  const showDamagedTags = can("DamagedTags");
  const showTags =
    showGenerateQR || showCMR || showAssignDept || showAssignRM ||
    showTagBuffer || showTagMLS || showTagFPS || showTagsHistory || showPendingUan || showDamagedTags;
  const showReports = can("Reports");
  const showTagsData = can("TagsData");
  const showTagBoxes = can("TagBoxes");
  const showTracking = can("RFIDTracking");
  const showLifecycle = can("RFIDLifecycle");
  const showInventory = can("Inventory");
  const showDispatch = can("Dispatch");
  const showSeasons = can("Seasons");
  const showMasterData = can("MasterData");
  // Master Management also links the existing Users (and, for SuperAdmin, Roles) pages
  // (isEntityUser() directly: `entity` is declared further down)
  const showMasters = !isEntityUser() && (showSeasons || showMasterData || showUsers || superAdmin);
  // Department / Rice Mill / Godown / MLS Point / FPS users: My Account and
  // Change Password always, plus the modules SuperAdmin allowed for their type
  const entity = isEntityUser();
  const session = entity ? getEntitySession() : null;
  // the Dashboard is always shown (office and supply chain users)
  const showDashboard = true;
  const showProfiles = !entity && (superAdmin || showUsers);
  const homePath = "/oemwelcome";

  // ---- menu building blocks (plain functions, so nothing re-mounts on a re-render) ----
  const title = (text) => <li className="menu-title" key={`t-${text}`}>{text}</li>;
  // a top-level link; `clearGroup` closes any open group (the Dashboard does)
  const item = (to, icon, label, paths, clearGroup) => (
    <li key={to}>
      <Link
        to={to}
        className={linkClass(paths || [to])}
        title={label}
        onClick={clearGroup ? () => { localStorage.setItem("OPEN_MENU", ""); setOpenMenu(""); } : undefined}
      >
        <i className={`bx ${icon}`} aria-hidden="true" />
        <span>{label}</span>
      </Link>
    </li>
  );
  // a group with sub pages; falsy entries (pages the user may not open) are left out
  const group = (key, id, icon, label, subs) => {
    const items = subs.filter(Boolean);
    if (!items.length) return null;
    return (
      <li key={key}>
        <a
          href={`#${key}`}
          onClick={(e) => { e.preventDefault(); openOnly(key); }}
          className={`has-arrow waves-effect mennnu${openMenu === key ? " active" : ""}`}
          aria-expanded={openMenu === key}
          title={label}
        >
          <i className={`bx ${icon}`} aria-hidden="true" />
          <span>{label}</span>
        </a>
        <ul id={id} className={subMenuClass(key)} aria-expanded={openMenu === key}>
          {items}
        </ul>
      </li>
    );
  };
  const sub = (to, label) => (
    <li key={`${to}-${label}`}><Link to={to} className={linkClass([to])}>{label}</Link></li>
  );

  return (
    <>
      <style>{sideMenuStyles}</style>
      <div className="vertical-menu">
        <Link
          to={homePath}
          className="rm-side-brand"
          onClick={() => {
            localStorage.setItem("OPEN_MENU", "");
            setOpenMenu("");
          }}
        >
          <img src={state.logo} alt={`${state.dept} logo`} />
          <span className="rm-side-brand-text" style={{ minWidth: 0 }}>
            <span className="t">RFID Asset Management</span>
            {/* "Andhra Pradesh State Civil Supplies ..." -> "A.P. State Civil Supplies ..." */}
            <span className="s" title={state.dept}>{state.dept.replace(state.name, state.short)}</span>
          </span>
        </Link>
        <div data-simplebar className="h-100">
          <div id="sidebar-menu">
            <ul className="metismenu list-unstyled" id="side-menu">
              {/* ===== Menu, in the order of the work: locations -> tags -> tracking -> reports -> administration ===== */}
              {title(entity ? session.label || "Menu" : "Menu")}
              {showDashboard && item("/oemwelcome", "bx-grid-alt", "Dashboard", ["/oemwelcome", "/oemwelcome/"], true)}

              {(showDepartments || showRiceMills || showBuffer || showMLS || showFPS) && title("Locations")}
              {showDepartments && group("department", "departmentMenu", "bx-building-house", "Departments", [
                sub("/oemdepartments", "Details"),
              ])}
              {showRiceMills && group("ricemill", "riceMillMenu", "bx-buildings", "Rice Mills", [
                sub("/tcsricemills", "Details"),
              ])}
              {showBuffer && group("buffer", "bufferGodownMenu", "bx-package", "Buffer Godowns", [
                sub("/tcsfci", "Details"),
              ])}
              {showMLS && group("mls", "mlsPointMenu", "bx-map-pin", "MLS Points", [
                sub("/tcsmls", "Details"),
              ])}
              {showFPS && group("fps", "fairPriceShopMenu", "bx-store", "Fair Price Shops", [
                sub("/tcsfps", "Details"),
              ])}

              {(showTags || showTagsData || showTagBoxes) && title("RFID Tags")}
              {showTags && group("tags", "tagsMenu", "bx-purchase-tag", "Tags & Assignments", [
                showGenerateQR && sub("/oemgenerateserial", "Generate QR Code"),
                showCMR && sub("/oemtcsrmgodown", "CMR Transactions"),
                showAssignDept && sub("/oemtagsassigndept", "Assign Tag Boxes to Dept."),
                showAssignRM && sub("/oemtagsassignricemill", "Assign Tag Boxes to Rice Mill"),
                showTagBuffer && sub("/oemtagsassignfci", "Buffer Godown"),
                showTagMLS && sub("/oemtagsassignmls", "MLS Point"),
                showTagFPS && sub("/oemtagsassignrs", "Fair Price Shop"),
                showTagsHistory && sub("/oemtagshistory", "Tags History"),
                showPendingUan && sub("/oempendinguans", "Pending UANs"),
                showDamagedTags && sub("/oemdamagedtags", "Damaged Tags"),
              ])}
              {showTagsData && item("/oemtagsdata", "bx-data", "Tags Data")}
              {showTagBoxes && item("/oemtagboxes", "bx-box", "Tag Boxes")}

              {(showDispatch || showTracking || showLifecycle || showInventory) && title("Tracking")}
              {showDispatch && group("dispatch", "dispatchMenu", "bxs-truck", "Dispatch & CMR", [
                sub("/oemdispatches", "Dispatches (CMR / UAN)"),
                sub("/oemtruckack", "Truck Sheet Acknowledgement"),
                sub("/oemcmrview", "Milling CMR View"),
              ])}
              {showTracking && item("/oemrfidtracking", "bx-target-lock", "RFID Tracking")}
              {showLifecycle && group("lifecycle", "lifecycleMenu", "bx-sync", "RFID Lifecycle", [
                sub("/oemactivecycles", "Active Cycles"),
                sub("/oemcompletedcycles", "Completed Cycles"),
                sub("/oemcyclehistory", "Cycle History"),
              ])}
              {showInventory && group("inventory", "inventoryMenu", "bx-store-alt", "Inventory Management", [
                sub("/oemlocationstock", "Location-wise Stock"),
                sub("/oemrfidstock", "RFID Stock"),
                sub("/oemboxstock", "Box Stock"),
                sub("/oemreconciliation", "Inventory Reconciliation"),
              ])}

              {showReports && title("Reports")}
              {showReports && group("reports", "reportsMenu", "bx-bar-chart-alt-2", "Reports", [
                sub("/TagCycleReports", "Tag Cycle Details"),
              ])}

              {(showMasters || showProfiles || superAdmin) && title("Administration")}
              {showMasters && group("masters", "mastersMenu", "bx-layer", "Master Management", [
                showSeasons && sub("/oemseasonmaster", "Season Master"),
                showMasterData && sub("/oemlocationmaster", "Location Master"),
                showMasterData && sub("/oemstatemaster", "State Master"),
                showMasterData && sub("/oemdistrictmaster", "District Master"),
                showUsers && sub("/oemadmin", "User Management"),
                superAdmin && sub("/oemsettings", "Role Management"),
              ])}
              {showProfiles && group("profile", "profileMenu", "bx-user-circle", "Profiles", [
                superAdmin && sub("/oemsuperadmin", "Super Admin"),
                showUsers && sub("/oemadmin", "Users"),
                superAdmin && sub("/oempermissions", "Permissions"),
                superAdmin && sub("/oemsettings", "Roles"),
                superAdmin && sub("/oementitylogins", "Entity Logins"),
                superAdmin && sub("/oemappsettings", "Settings"),
              ])}
              {superAdmin && group("monitoring", "monitoringMenu", "bx-pulse", "Monitoring", [
                sub("/oemerrorlogs", "Error Logs"),
              ])}

              {entity && (
                <>
                  {/* Change Password opens from the button on My Account */}
                  <li>
                    <Link to="/entityhome" className={linkClass(["/entityhome", "/entitypassword"])}>
                      <i className="bx bx-user-circle" />
                      <span>My Account</span>
                    </Link>
                  </li>
                  <li>
                    <Link to="/oemlogout" className="mennnu">
                      <i className="bx bx-log-out" />
                      <span>Logout</span>
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}

export default SideMenu;