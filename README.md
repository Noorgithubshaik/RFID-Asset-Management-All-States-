# RFID Asset Management (multi-state)

National version of the AP RiceManagement project. One deployment and one database
serve every state; each state only sees its own data and its own logos.

- `backend/` – Node / Express / Sequelize / MySQL, unpacked from `RiceMillDB - Copy (4).zip`
  (without `node_modules` and the WhatsApp session folder `.wwebjs_auth`).
- `web/` – React web, copied from `RiceManagement Web old` (without `node_modules`, `.git`,
  `src_old`, `src_new_backup`).

The two original folders were not changed.

## How states work

1. **Sign-in screen** – a browser without a saved state shows *Select your state* first.
   The choice is saved in the browser (`localStorage.SELECTED_STATE`) and kept across sign-outs.
2. **Change state** – only SuperAdmin: *Profiles > Super Admin > State > Change state*. It
   signs out and clears the state, so the sign-in screen asks again.
3. **Every API call** sends `X-State-Code: <code>` (`web/src/common/apiToken.js`).
4. **Server** (`backend/config/stateContext.js`):
   - every state-owned table has a `TenantState` column (the state the row belongs to).
     It is separate from the `StateCode` address column of admin / fci / mlstore / rationshop,
     which keeps its meaning. Sequelize hooks add `TenantState = <state>` to every
     find / count / update / delete, and set it on every create (an edit can never move a row
     to another state);
   - raw SQL uses `stateSql()` (EntityAuth, LoginLock, DeptTable, CmrChildTables);
   - shared tables: `states`, `cities`, `settings` (serial / tag box number format stays national,
     so serial numbers stay unique across the country), `superadmin`;
   - requests without the header are Andhra Pradesh (`DEFAULT_STATE`, env, default `AP`), so the
     existing Android app keeps working;
   - entity login tokens carry the state and are refused in another state;
   - calls to the APSCSCL servers (`*.ap.gov.in`) are refused for any state other than AP. The web
     hides *Load data* and *Get UAN Nos* for those states.

## Branding

`web/src/common/stateConfig.js` lists the states with their department / corporation name and
banner colour. Logos are in `web/src/images/states/<CODE>.png`, downloaded from Wikipedia by
`web/scripts/fetch-state-logos.mjs` (sources in `SOURCES.md`). AP keeps its APSCSCL logo. Replace a
file with the department's official logo under the same name when the state supplies one.
**Check the department names with each state before go-live.**

Used in: sign-in / sign-out screen, side menu, top bar (state name), dashboard banner, QR label PDF
("Govt. of <State>" + state logo; PMGKAY logo stays).

Module names (Rice Mill, Buffer Godown, MLS Point, FPS, CMR, ...) are the same for every state for now.

## Added from the new web (`ricemanagement project new`)

- Dashboard **Tag Movement**: movements per day (7 / 14 / 30 days), by destination, and recent
  activity. Backend: `POST /tagsHistoryRoutes/getActivitySummary`.
- **Intro animation** on the sign-in page (once per browser session, with Skip).

## CMR / truck documents (from the AP Paddy Procurement Portal video)
Menu *Dispatch (CMR / Truck)*, permission `Dispatch`. Needs, once, in `backend/`:
`node scripts/add-dispatch-tables.mjs` then `node scripts/add-dispatch-details.mjs`.
- **Delivery details** on a dispatch (Custom Milled Rice Delivery form): way bill no / date (unique
  per state), driver licence, grade code, bag type, net weight (MT), broken %, last consignment, fine rice.
- **PDF documents** on the dispatch page: CMR / delivery order, truck sheet (every box and tag),
  way bill, acknowledgement receipt. Each has a QR code of the document number and UAN.
- **Truck Sheet Acknowledgement** (`/oemtruckack`): trucks by date range / season, awaiting or done.
  The receiver ticks the verification statement and enters moisture, broken %, foreign matter,
  damaged % and net weight received. Readings over the FAQ limits (`FAQ_LIMITS` in
  `DispatchController.js`: 14 / 25 / 1 / 5 %) are flagged and need a remark.
- **Milling CMR View** (`/oemcmrview`): season + leg, *Get details*: per rice mill totals
  (trucks, bags, MT, in transit, delivered, awaiting acknowledgement, FAQ flagged), Excel download.

## Database

**New install:** `backend/database/rfidassetmanagement.sql` creates the `rfidassetmanagement` database
(the backend's default; set `DB_NAME` to use another name):

```
mysql -u root -p < backend/database/rfidassetmanagement.sql
```

It is the AP dump (`ricemanagement.sql`) unchanged, every table and row, followed by the multi-state
changes: `TenantState VARCHAR(2) NOT NULL DEFAULT 'AP'` and an index on the 26 state-owned tables,
and the UNIQUE keys on `pcc_code` (rice_mills, godown, fair_price_shops), `UANNO` (ricemills) and
login_locks made per state. To rebuild it from a newer dump:
`node scripts/build-rfid-sql.mjs <path to ricemanagement.sql>`.

**Upgrading a live AP database in place** (instead of importing the file):

```
mysqldump ricemanagement > backup_before_multistate.sql
cd backend
node scripts/migrate-multistate.js            # dry run: prints every change, changes nothing
node scripts/migrate-multistate.js --apply    # makes the changes
```

## Run

```
cd backend && npm install && npm start      # port 5055
cd web && npm install && npm run build      # or npm start for development
```

`web/.npmrc` sets `legacy-peer-deps=true`: `react-client-session` declares React 17 while the app
uses React 18 (same as the AP web), and npm would otherwise refuse to install.
