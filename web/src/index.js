// very first import: saves the backend address (common/apiConfig.js) before any page reads it
import "./common/apiConfig.js";
// browser console on / off (Profiles > Settings > Browser console)
import { installConsoleSilencer } from "./common/consoleSilencer.js";
import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { isEntityUser } from "./common/permissions.js";

// keeps every DataTable's header and rows in the same columns
import "./common/datatableScroll.js";

// The login page is loaded up front: it is the first screen, and it also
// loads the shared jQuery/bootstrap scripts and base CSS used by every page.
import LoginForm from "./oemadmin/login.js";

import RequirePermission from "./common/RequirePermission.js";
import AutoLogout from "./common/AutoLogout.js";
import GlobalProgress, { PageLoadingFallback } from "./common/GlobalProgress.js";
import { NotifyHost } from "./common/notify.js";
import { installErrorLogger, ErrorBoundary } from "./common/errorLogger.js";
import { installApiToken } from "./common/apiToken.js";
import { installTableExport } from "./common/tableExport.js";

// every error from every page goes to the errors table (Monitoring > Error Logs)
installErrorLogger();
// console on / off: the value saved on the server
installConsoleSilencer();
// the login token goes with every API call (axios and DataTables)
installApiToken();
// Excel / PDF / Print buttons above every data table
installTableExport();

// supply chain users change their password on /entitypassword instead of My Profile
function OfficeOnly({ children }) {
  return isEntityUser() ? <Navigate to="/entitypassword" replace /> : children;
}

// a page crash is caught and logged; moving to another page clears it
function PageErrorBoundary({ children }) {
  const location = useLocation();
  return <ErrorBoundary resetKey={location.pathname}>{children}</ErrorBoundary>;
}

import reportWebVitals from "./reportWebVitals";

// Shared stylesheets that pages import. They are imported here so they keep
// the same order as before (before modern-ui.css) now that pages load on demand.
import "datatables.net-dt/css/jquery.dataTables.min.css";
import "react-datepicker/dist/react-datepicker.css";

// Modern UI layer: keep this as the LAST stylesheet so it overrides page styles.
import "./assets/css/modern-ui.css";
// "Clean" design: light, one accent colour = the selected state's colour (stateConfig.js applyStateTheme).
// Remove this line to go back to the previous look.
import "./assets/css/gov-pro.css";

// Every other page is downloaded only when its route is opened, so the
// first load no longer pulls in code for all pages (charts, PDF, QR, ...).
// After the first screen is up, the page code is also fetched quietly in the
// background (see preloadPages), so clicking a menu item opens the page at once.
const pageLoaders = [];
const lazyPage = (loader) => {
  pageLoaders.push(loader);
  return lazy(loader);
};

let preloadStarted = false;
function preloadPages() {
  if (preloadStarted) return;
  preloadStarted = true;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
  let i = 0;
  // one page at a time, only when the browser is idle, so the current page isn't slowed down
  const next = () => {
    if (i >= pageLoaders.length) return;
    const loader = pageLoaders[i++];
    loader().catch(() => {}).finally(() => idle(next));
  };
  setTimeout(() => idle(next), 1500);
}
const OEMLogOut = lazyPage(() => import("./oemadmin/logout.js"));
const OEMWelcome = lazyPage(() => import("./oemadmin/welcome.js"));
const OEMSuperAdmin = lazyPage(() => import("./oemadmin/superadmin.js"));
const OEMPermissions = lazyPage(() => import("./oemadmin/permissions/permissions.js"));
const OEMSettings = lazyPage(() => import("./oemadmin/permissions/settings.js"));
const OEMAppSettings = lazyPage(() => import("./oemadmin/permissions/appsettings.js"));
const OEMDepartments = lazyPage(() => import("./oemadmin/department/departments.js"));
const EntityHome = lazyPage(() => import("./oemadmin/entity/entityhome.js"));
const EntityPassword = lazyPage(() => import("./oemadmin/entity/entitypassword.js"));
const EntityLogins = lazyPage(() => import("./oemadmin/entity/entitylogins.js"));

//oem admin
const OEMAdmin = lazyPage(() => import("./oemadmin/admin/admin.js"));
const OEMAdminAdd = lazyPage(() => import("./oemadmin/admin/adminadd.js"));
const OEMAdminView = lazyPage(() => import("./oemadmin/admin/adminview.js"));
const OEMAdminEdit = lazyPage(() => import("./oemadmin/admin/adminedit.js"));

const OEMRiceMills = lazyPage(() => import("./oemadmin/ricemill/ricemills.js"));
const OEMRiceMillAdd = lazyPage(() => import("./oemadmin/ricemill/ricemilladd.js"));
const OEMRiceMillView = lazyPage(() => import("./oemadmin/ricemill/ricemillview.js"));

const TCSRiceMills = lazyPage(() => import("./oemadmin/ricemill/tcsricemills.js"));

const OEMFci = lazyPage(() => import("./oemadmin/fci/fci.js"));
const OEMFciAdd = lazyPage(() => import("./oemadmin/fci/fciadd.js"));
const OEMFciView = lazyPage(() => import("./oemadmin/fci/fciview.js"));

const TCSFci = lazyPage(() => import("./oemadmin/fci/tcsfci.js"));

const OEMMlstore = lazyPage(() => import("./oemadmin/mlstore/mlstore.js"));
const OEMMlstoreAdd = lazyPage(() => import("./oemadmin/mlstore/mlstoreadd.js"));
const OEMMlstoreEdit = lazyPage(() => import("./oemadmin/mlstore/mlstoreedit.js"));
const TCSMLS = lazyPage(() => import("./oemadmin/mlstore/tcsmls.js"));

const OEMRationshop = lazyPage(() => import("./oemadmin/rationshop/rationshop.js"));
const OEMRationshopAdd = lazyPage(() => import("./oemadmin/rationshop/rationshopadd.js"));
const TCSFPS = lazyPage(() => import("./oemadmin/rationshop/tcsfps.js"));

const OEMTCSRmGdown = lazyPage(() => import("./oemadmin/tagsassign/tcsrmfci.js"));

//
const OEMTagsAssignFCI = lazyPage(() => import("./oemadmin/tagsassign/fciassign.js"));
const OEMMLSpointDashboard = lazyPage(() => import("./oemadmin/tagsassign/mlstore.js"));
const OEMTagsAssignRS = lazyPage(() => import("./oemadmin/tagsassign/rationshop.js"));
const OEMTagsAssignDept = lazyPage(() => import("./oemadmin/tagsassign/deptassign.js"));

const OEMTagsAssignRiceMill = lazyPage(() => import("./oemadmin/tagsassign/ricemillassign.js"));
const OEMTagsGenerateSerial = lazyPage(() => import("./oemadmin/tagsassign/generateserial.js"));

const TagCycleReports = lazyPage(() => import("./oemadmin/reports/TagCycleReports.js"));
const TagsData = lazyPage(() => import("./oemadmin/tagsassign/tagsdata.js"));
const TagBoxes = lazyPage(() => import("./oemadmin/tagboxes/tagboxes.js"));
const TagsHistory = lazyPage(() => import("./oemadmin/tagsassign/tagshistory.js"));
const PendingUans = lazyPage(() => import("./oemadmin/tagsassign/pendinguans.js"));
const DamagedTags = lazyPage(() => import("./oemadmin/tagsassign/damagedtags.js"));
const ErrorLogs = lazyPage(() => import("./oemadmin/monitoring/errorlogs.js"));
const MyProfile = lazyPage(() => import("./oemadmin/profile/profile.js"));
// RFID Tracking and RFID Lifecycle (from rfid-tracking-system new)
const RfidTracking = lazyPage(() => import("./oemadmin/tracking/rfidtracking.js"));
const ActiveCycles = lazyPage(() => import("./oemadmin/lifecycle/activecycles.js"));
const CompletedCycles = lazyPage(() => import("./oemadmin/lifecycle/completedcycles.js"));
const CycleHistory = lazyPage(() => import("./oemadmin/lifecycle/cyclehistory.js"));
// Inventory Management and Master Management (from rfid-tracking-system new)
const LocationStock = lazyPage(() => import("./oemadmin/inventory/locationstock.js"));
const RfidStock = lazyPage(() => import("./oemadmin/inventory/rfidstock.js"));
const BoxStock = lazyPage(() => import("./oemadmin/inventory/boxstock.js"));
const Reconciliation = lazyPage(() => import("./oemadmin/inventory/reconciliation.js"));
const SeasonMaster = lazyPage(() => import("./oemadmin/masters/seasonmaster.js"));
const LocationMaster = lazyPage(() => import("./oemadmin/masters/locationmaster.js"));
const StateMaster = lazyPage(() => import("./oemadmin/masters/statemaster.js"));
const DistrictMaster = lazyPage(() => import("./oemadmin/masters/districtmaster.js"));
// our own CMR / UAN generation and truck tracking
const Dispatches = lazyPage(() => import("./oemadmin/dispatch/dispatches.js"));
const DispatchPage = lazyPage(() => import("./oemadmin/dispatch/dispatch.js"));
const TruckAck = lazyPage(() => import("./oemadmin/dispatch/truckack.js"));
const CmrView = lazyPage(() => import("./oemadmin/dispatch/cmrview.js"));

// shown for the moment a page's code is being downloaded
const PageLoading = () => (
  <div style={{ padding: "40px", textAlign: "center", color: "#6c757d" }}>
    Loading...
  </div>
);

export default function MainForm() {
  React.useEffect(() => { preloadPages(); }, []);
  return (
    <BrowserRouter>
      <AutoLogout />
      <GlobalProgress />
      <NotifyHost />
      <PageErrorBoundary>
      <Suspense fallback={<PageLoadingFallback />}>
      <Routes>
        <Route exact path="/" element={<LoginForm />}></Route>
        <Route exact path="/oemlogout" element={<OEMLogOut />}></Route>

        <Route path="/oemsuperadmin" element={<RequirePermission superAdminOnly><OEMSuperAdmin /></RequirePermission>}></Route>
        <Route path="/oemwelcome" element={<RequirePermission><OEMWelcome /></RequirePermission>}></Route>
        <Route path="/oempermissions" element={<RequirePermission superAdminOnly><OEMPermissions /></RequirePermission>}></Route>
        <Route path="/oemsettings" element={<RequirePermission superAdminOnly><OEMSettings /></RequirePermission>}></Route>
        <Route path="/oemappsettings" element={<RequirePermission superAdminOnly><OEMAppSettings /></RequirePermission>}></Route>
        <Route path="/oemdepartments" element={<RequirePermission module="Department" action="allow"><OEMDepartments /></RequirePermission>}></Route>
        <Route path="/oementitylogins" element={<RequirePermission superAdminOnly><EntityLogins /></RequirePermission>}></Route>
        {/* Department / Rice Mill / Godown / MLS Point / FPS users */}
        <Route path="/entityhome" element={<RequirePermission entityOnly><EntityHome /></RequirePermission>}></Route>
        <Route path="/entitypassword" element={<RequirePermission entityOnly><EntityPassword /></RequirePermission>}></Route>

        <Route path="/oemadmin" element={<RequirePermission module="Users" action="allow"><OEMAdmin /></RequirePermission>}></Route>
        <Route path="/oemaadmin" element={<RequirePermission module="Users" action="add"><OEMAdminAdd /></RequirePermission>}></Route>
        <Route path="/oemvadmin" element={<RequirePermission module="Users" action="view"><OEMAdminView /></RequirePermission>}></Route>
        <Route path="/oemeadmin" element={<RequirePermission module="Users" action="edit"><OEMAdminEdit /></RequirePermission>}></Route>

        <Route path="/oemricemills" element={<RequirePermission module="RiceMills" action="allow"><OEMRiceMills /></RequirePermission>}></Route>
        <Route path="/oemaricemill" element={<RequirePermission module="RiceMills" action="add"><OEMRiceMillAdd /></RequirePermission>}></Route>
        <Route path="/oemvricemill" element={<RequirePermission module="RiceMills" action="view"><OEMRiceMillView /></RequirePermission>}></Route>

        <Route path="/tcsricemills" element={<RequirePermission module="RiceMills" action="allow"><TCSRiceMills /></RequirePermission>}></Route>

        <Route path="/oemfci" element={<RequirePermission module="FCI" action="allow"><OEMFci /></RequirePermission>}></Route>
        <Route path="/oemafci" element={<RequirePermission module="FCI" action="add"><OEMFciAdd /></RequirePermission>}></Route>
        <Route path="/oemvfci" element={<RequirePermission module="FCI" action="view"><OEMFciView /></RequirePermission>}></Route>

        <Route path="/tcsfci" element={<RequirePermission module="FCI" action="allow"><TCSFci /></RequirePermission>}></Route>

        <Route path="/oemmlstore" element={<RequirePermission module="MLStore" action="allow"><OEMMlstore /></RequirePermission>}></Route>
        <Route path="/oemamlstore" element={<RequirePermission module="MLStore" action="add"><OEMMlstoreAdd /></RequirePermission>}></Route>
        <Route path="/oememlstore" element={<RequirePermission module="MLStore" action="edit"><OEMMlstoreEdit /></RequirePermission>}></Route>

        <Route path="/tcsmls" element={<RequirePermission module="MLStore" action="allow"><TCSMLS /></RequirePermission>}></Route>

        <Route path="/oemrationshop" element={<RequirePermission module="RationShop" action="allow"><OEMRationshop /></RequirePermission>}></Route>
        <Route path="/oemarationshop" element={<RequirePermission module="RationShop" action="add"><OEMRationshopAdd /></RequirePermission>}></Route>
        <Route path="/tcsfps" element={<RequirePermission module="RationShop" action="allow"><TCSFPS /></RequirePermission>}></Route>


        <Route path="/oemtagsassignfci" element={<RequirePermission module="BufferGodown" action="allow"><OEMTagsAssignFCI /></RequirePermission>}></Route>
        <Route path="/oemtagsassignmls" element={<RequirePermission module="MLSPoint" action="allow"><OEMMLSpointDashboard /></RequirePermission>}></Route>
        <Route path="/oemtagsassignrs" element={<RequirePermission module="FairPriceShop" action="allow"><OEMTagsAssignRS /></RequirePermission>}></Route>
        <Route path="/TagCycleReports" element={<RequirePermission module="Reports" action="allow"><TagCycleReports /></RequirePermission>}></Route>
        <Route path="/oemtagsdata" element={<RequirePermission module="TagsData" action="allow"><TagsData /></RequirePermission>}></Route>
        <Route path="/oemtagboxes" element={<RequirePermission module="TagBoxes" action="allow"><TagBoxes /></RequirePermission>}></Route>
        <Route path="/oemtagshistory" element={<RequirePermission module="TagsHistory" action="allow"><TagsHistory /></RequirePermission>}></Route>
        <Route path="/oempendinguans" element={<RequirePermission module="PendingUAN" action="allow"><PendingUans /></RequirePermission>}></Route>
        <Route path="/oemdamagedtags" element={<RequirePermission module="DamagedTags" action="allow"><DamagedTags /></RequirePermission>}></Route>
        <Route
          path="/oemtagsassigndept"
          element={<RequirePermission module="AssignDept" action="allow"><OEMTagsAssignDept /></RequirePermission>}
        ></Route>

        <Route
          path="/oemtagsassignricemill"
          element={<RequirePermission module="AssignRiceMill" action="allow"><OEMTagsAssignRiceMill /></RequirePermission>}
        ></Route>
        <Route
          path="/oemgenerateserial"
          element={<RequirePermission module="GenerateSerial" action="allow"><OEMTagsGenerateSerial /></RequirePermission>}
        ></Route>
        <Route path="/oemerrorlogs" element={<RequirePermission superAdminOnly><ErrorLogs /></RequirePermission>}></Route>
        <Route path="/oemrfidtracking" element={<RequirePermission module="RFIDTracking" action="allow"><RfidTracking /></RequirePermission>}></Route>
        <Route path="/oemactivecycles" element={<RequirePermission module="RFIDLifecycle" action="allow"><ActiveCycles /></RequirePermission>}></Route>
        <Route path="/oemcompletedcycles" element={<RequirePermission module="RFIDLifecycle" action="allow"><CompletedCycles /></RequirePermission>}></Route>
        <Route path="/oemcyclehistory" element={<RequirePermission module="RFIDLifecycle" action="allow"><CycleHistory /></RequirePermission>}></Route>
        <Route path="/oemdispatches" element={<RequirePermission module="Dispatch" action="allow"><Dispatches /></RequirePermission>}></Route>
        <Route path="/oemdispatch" element={<RequirePermission module="Dispatch" action="allow"><DispatchPage /></RequirePermission>}></Route>
        <Route path="/oemtruckack" element={<RequirePermission module="Dispatch" action="allow"><TruckAck /></RequirePermission>}></Route>
        <Route path="/oemcmrview" element={<RequirePermission module="Dispatch" action="allow"><CmrView /></RequirePermission>}></Route>
        <Route path="/oemlocationstock" element={<RequirePermission module="Inventory" action="allow"><LocationStock /></RequirePermission>}></Route>
        <Route path="/oemrfidstock" element={<RequirePermission module="Inventory" action="allow"><RfidStock /></RequirePermission>}></Route>
        <Route path="/oemboxstock" element={<RequirePermission module="Inventory" action="allow"><BoxStock /></RequirePermission>}></Route>
        <Route path="/oemreconciliation" element={<RequirePermission module="Inventory" action="allow"><Reconciliation /></RequirePermission>}></Route>
        <Route path="/oemseasonmaster" element={<RequirePermission module="Seasons" action="allow"><SeasonMaster /></RequirePermission>}></Route>
        <Route path="/oemlocationmaster" element={<RequirePermission module="MasterData" action="allow"><LocationMaster /></RequirePermission>}></Route>
        <Route path="/oemstatemaster" element={<RequirePermission module="MasterData" action="allow"><StateMaster /></RequirePermission>}></Route>
        <Route path="/oemdistrictmaster" element={<RequirePermission module="MasterData" action="allow"><DistrictMaster /></RequirePermission>}></Route>
        {/* own account (office users and SuperAdmin; supply chain users have /entitypassword) */}
        <Route path="/oemprofile" element={<RequirePermission><OfficeOnly><MyProfile /></OfficeOnly></RequirePermission>}></Route>
        <Route path="/oemtcsrmgodown" element={<RequirePermission module="CMRTransactions" action="allow"><OEMTCSRmGdown /></RequirePermission>}></Route>
      </Routes>
      </Suspense>
      </PageErrorBoundary>
    </BrowserRouter>
  );
}
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<MainForm />);
reportWebVitals();