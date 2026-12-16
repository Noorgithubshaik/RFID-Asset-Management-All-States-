import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import axios from "axios";

/*
 * Top progress bar shown on every page.
 * It runs while:
 *   - the app / a full browser reload is loading,
 *   - a page's code is being downloaded (lazy route),
 *   - any axios request is in flight (data loading).
 * Pages need no changes: axios interceptors are registered once, globally.
 */

let active = 0;
const listeners = new Set();
// corner badge: only for loads still running after this long
const BADGE_DELAY = 800;
// after a page has opened (its loading box closed), its first data loads run quietly
// for this long, so the user does not see a second loader straight after the first
const QUIET_AFTER_PAGE = 1500;
let quietUntil = 0;
const notify = () => listeners.forEach((fn) => fn(active));

export const progressStart = () => { active += 1; notify(); };
export const progressDone = () => { active = Math.max(0, active - 1); notify(); };

let installed = false;
function installAxiosInterceptors() {
  if (installed) return;
  installed = true;
  // requests sent with { silentProgress: true } load in the background
  // and don't show the full-page loader
  const counted = (config) => !(config && config.silentProgress);
  axios.interceptors.request.use(
    (config) => { if (counted(config)) progressStart(); return config; },
    (error) => { if (counted(error && error.config)) progressDone(); return Promise.reject(error); }
  );
  axios.interceptors.response.use(
    (response) => { if (counted(response.config)) progressDone(); return response; },
    (error) => { if (counted(error && error.config)) progressDone(); return Promise.reject(error); }
  );
}
installAxiosInterceptors();

// Sign-in / sign-out screens never show the loader.
const NO_LOADER_PATHS = ["/", "/oemlogout"];
const isNoLoaderPath = () =>
  NO_LOADER_PATHS.includes(window.location.pathname.replace(/\/+$/, "") || "/");

// On a full reload, count as "busy" until the page's HTML and scripts are in
// (DOMContentLoaded), not until every image has downloaded, and never longer
// than 1 second.
let documentBusy = document.readyState === "loading";
if (documentBusy) {
  progressStart();
  const finish = () => { if (documentBusy) { documentBusy = false; progressDone(); } };
  document.addEventListener("DOMContentLoaded", finish, { once: true });
  setTimeout(finish, 1000);
}

const svgProps = {
  width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true",
};

export const CHAIN = [
  { // rice mill: factory with chimney
    label: "Rice Mill",
    icon: (
      <svg {...svgProps}>
        <path d="M3 21V11l6 3v-3l6 3V5h4v16z" />
        <path d="M7 18h2M12 18h2" />
      </svg>
    ),
  },
  { // godown: warehouse
    label: "Godown",
    icon: (
      <svg {...svgProps}>
        <path d="M3 10l9-6 9 6v11H3z" />
        <path d="M8 21v-7h8v7M8 17.5h8" />
      </svg>
    ),
  },
  { // MLS point: delivery truck
    label: "MLS Point",
    icon: (
      <svg {...svgProps}>
        <path d="M2 6h11v10H2zM13 9h4l3 3v4h-7" />
        <circle cx="6" cy="18" r="1.8" />
        <circle cx="16" cy="18" r="1.8" />
      </svg>
    ),
  },
  { // fair price shop: storefront
    label: "Fair Price Shop",
    icon: (
      <svg {...svgProps}>
        <path d="M4 9l1-5h14l1 5" />
        <path d="M4 9a2.7 2.7 0 005.3 0 2.7 2.7 0 005.4 0A2.7 2.7 0 0020 9" />
        <path d="M5 12v8h14v-8M10 20v-4h4v4" />
      </svg>
    ),
  },
];

// Each step lights up in turn (0.6s apart), and the line to the next step fills.
const GP_CSS = `
.gp-node{width:44px;height:44px;margin:0 auto;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:#eef2fa;color:#8a9bc0;animation:gp-node 2.4s ease-in-out infinite}
.gp-label{font-size:10px;line-height:1.2;color:#6c757d;margin-top:6px}
.gp-line{flex:1;min-width:14px;height:4px;margin-top:20px;border-radius:2px;background:#e6ebf5;overflow:hidden}
.gp-line span{display:block;height:100%;width:0;background:linear-gradient(90deg,#3157a4,#6c9cff);animation:gp-line 2.4s ease-in-out infinite}
@keyframes gp-node{
  0%,100%{background:#eef2fa;color:#8a9bc0;transform:scale(1);box-shadow:none}
  8%,30%{background:#3157a4;color:#fff;transform:scale(1.12);box-shadow:0 4px 12px rgba(49,87,164,.4)}
  45%{background:#eef2fa;color:#8a9bc0;transform:scale(1);box-shadow:none}
}
@keyframes gp-line{
  0%{width:0;opacity:1}
  25%,60%{width:100%;opacity:1}
  80%,100%{width:100%;opacity:0}
}
.gp-node-sm{width:26px;height:26px;margin:0}
.gp-node-sm svg{width:15px;height:15px}
.gp-line-sm{min-width:10px;width:10px;flex:none;height:3px;margin-top:0}
@media (prefers-reduced-motion: reduce){.gp-node,.gp-line span{animation:none}}
`;

export function ProgressBar({ busy }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer;
    if (busy) {
      setVisible(true);
    } else {
      // keep it up briefly so it doesn't blink between back-to-back requests
      timer = setTimeout(() => setVisible(false), 300);
    }
    return () => clearTimeout(timer);
  }, [busy]);

  // wait before showing, so normal (fast) loads never show the badge at all;
  // right after a page has opened, wait until the quiet time is over
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    if (!visible) { setDelayed(false); return undefined; }
    const wait = documentBusy ? 200 : Math.max(BADGE_DELAY, quietUntil - Date.now());
    const t = setTimeout(() => setDelayed(true), wait);
    return () => clearTimeout(t);
  }, [visible]);

  if (!visible || !delayed) return null;
  // the first full page load gets the big centered box; data requests on an
  // open page get a small corner badge, so the page stays visible and usable
  return documentBusy ? <LoaderOverlay /> : <LoaderBadge />;
}

// Small, non-blocking badge in the bottom-right corner (same 4 icons).
export function LoaderBadge() {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed", right: 18, bottom: 18, zIndex: 20000, pointerEvents: "none",
        display: "flex", alignItems: "center", gap: 10, padding: "8px 14px 8px 10px",
        background: "#fff", borderRadius: 24, boxShadow: "0 6px 20px rgba(32,59,112,.22)",
      }}
    >
      <style>{GP_CSS}</style>
      <div style={{ display: "flex", alignItems: "center" }}>
        {CHAIN.map((step, i) => (
          <React.Fragment key={step.label}>
            <div
              className="gp-node gp-node-sm"
              title={step.label}
              style={{ animationDelay: `${i * 0.6}s` }}
            >
              {step.icon}
            </div>
            {i < CHAIN.length - 1 && (
              <div className="gp-line gp-line-sm">
                <span style={{ animationDelay: `${i * 0.6 + 0.25}s` }} />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
      <span style={{ fontSize: 12, fontWeight: 600, color: "#203b70", whiteSpace: "nowrap" }}>
        Loading data...
      </span>
    </div>
  );
}

// The centered loading box (rice mill -> godown -> MLS point -> fair price shop).
export function LoaderOverlay({ slow = false }) {
  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 20000,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "rgba(244,246,251,0.55)", pointerEvents: "none",
      }}
    >
      <style>{GP_CSS}</style>
      <div
        role="progressbar"
        aria-label="Loading"
        aria-busy="true"
        style={{
          width: 360, maxWidth: "90vw", padding: "24px 22px 20px", borderRadius: 14, background: "#fff",
          boxShadow: "0 10px 30px rgba(32,59,112,.18)", textAlign: "center",
        }}
      >
        <div style={{ fontWeight: 600, color: "#203b70", fontSize: 15 }}>Loading data...</div>
        <div style={{ fontSize: 12, color: "#6c757d", margin: "2px 0 18px" }}>Please wait</div>

        {/* supply chain: rice mill -> godown -> MLS point -> fair price shop */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "center" }}>
          {CHAIN.map((step, i) => (
            <React.Fragment key={step.label}>
              <div style={{ width: 56 }}>
                <div className="gp-node" style={{ animationDelay: `${i * 0.6}s` }}>{step.icon}</div>
                <div className="gp-label">{step.label}</div>
              </div>
              {i < CHAIN.length - 1 && (
                <div className="gp-line">
                  <span style={{ animationDelay: `${i * 0.6 + 0.25}s` }} />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>

        {slow && (
          <div style={{ marginTop: 16, fontSize: 12, color: "#6c757d", pointerEvents: "auto" }}>
            This is taking longer than usual.{" "}
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                border: "1px solid #3157a4", background: "#fff", color: "#3157a4",
                borderRadius: 6, padding: "2px 10px", fontSize: 12, cursor: "pointer",
              }}
            >
              Reload
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function GlobalProgress() {
  const [count, setCount] = useState(active);
  const location = useLocation();

  const [, setFallback] = useState(0);
  useEffect(() => {
    const onChange = (n) => { setCount(n); setFallback(fallbackShown); };
    listeners.add(onChange);
    onChange(active);
    return () => listeners.delete(onChange);
  }, []);

  // a new page: its first data loads are quiet (no badge on top of the page opening).
  // (There used to be a fixed 0.4 s "busy" on every route change; it showed the
  // badge on every page even when nothing was loading, so it was removed.)
  useEffect(() => {
    quietUntil = Date.now() + QUIET_AFTER_PAGE;
  }, [location.pathname]);

  // no loader on the sign-in / sign-out screens
  const path = location.pathname.replace(/\/+$/, "") || "/";
  if (NO_LOADER_PATHS.includes(path)) return null;

  // while the page placeholder is on screen it draws the loader itself,
  // so the global one stays hidden (no two boxes on top of each other)
  if (fallbackShown > 0) return null;
  return <ProgressBar busy={count > 0} />;
}

let fallbackShown = 0;

// Used as the Suspense fallback while a lazy page's code downloads.
// It renders the loader directly instead of plain "Loading..." text.
export function PageLoadingFallback() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    fallbackShown += 1;
    notify();
    const t = setTimeout(() => setSlow(true), 15000);
    return () => {
      clearTimeout(t);
      fallbackShown -= 1;
      // the page is on screen now: its first data loads run without the corner badge
      quietUntil = Date.now() + QUIET_AFTER_PAGE;
      notify();
    };
  }, []);
  return (
    <div style={{ minHeight: "100vh" }}>
      {/* sign-out screen: plain empty page for the moment its code loads */}
      {!isNoLoaderPath() && <LoaderOverlay slow={slow} />}
    </div>
  );
}
