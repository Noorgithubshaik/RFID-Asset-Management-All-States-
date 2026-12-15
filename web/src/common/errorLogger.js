// Stores every error from the web pages in the `errors` table (POST /errorRoutes).
//
//  - every failed API call (network error or HTTP 4xx / 5xx)
//  - JavaScript errors and unhandled promise errors
//  - page crashes (ErrorBoundary below)
//  - the pages' own logError(...) calls are kept; they are filled in with the
//    page address and the signed-in user, and an automatic entry for the same
//    error is skipped so it is not stored twice.
//
// Imported once in index.js. Monitoring > Error Logs shows the table.
import React from "react";
import axios from "axios";

const ERROR_ROUTE = "/errorRoutes";
const PAGE_LOG_WAIT = 1500; // ms to wait for the page's own logError before logging automatically
const recentPageLogs = []; // { msg, t } posted by the pages themselves
const recentFailures = []; // { msg, t, url, status } failed API calls, to fill in the pages' own logs
const recentAuto = new Map(); // key -> time, so a repeating error is stored once per 10 s
let sentThisMinute = 0;
let minuteStart = Date.now();

const apiBase = () => {
  const host = localStorage.getItem("API_HOST");
  const port = localStorage.getItem("API_PORT");
  return host ? `http://${host}:${port}` : "";
};

const currentUser = () => {
  // office users and supply chain (entity) users both store these at sign in
  const name = localStorage.getItem("USER_USERNAME") || "";
  const role = localStorage.getItem("USER_ROLE") || "";
  return { UserName: name.slice(0, 50), UserRole: role.slice(0, 50) };
};

const pageUrl = () => `${window.location.pathname}${window.location.search}`.slice(0, 300);

const isErrorLogRequest = (config) =>
  !!config && typeof config.url === "string" && /\/errorRoutes\/?(\?|$)/.test(config.url) && (config.method || "").toLowerCase() === "post";

// store one error (never throws)
export function logClientError(entry) {
  const base = apiBase();
  if (!base) return;
  const now = Date.now();
  if (now - minuteStart > 60000) { minuteStart = now; sentThisMinute = 0; }
  if (sentThisMinute >= 60) return; // a loop of errors must not flood the server
  const key = `${entry.FormName}|${entry.FunctionName}|${entry.ErrorMessage}`;
  if (now - (recentAuto.get(key) || 0) < 10000) return;
  recentAuto.set(key, now);
  sentThisMinute++;

  axios
    .post(
      `${base}${ERROR_ROUTE}`,
      {
        ApplicationType: "WEB",
        PageUrl: pageUrl(),
        ...currentUser(),
        Added_On: new Date(),
        ...entry,
        ErrorMessage: String(entry.ErrorMessage || "Unknown error").slice(0, 1000),
      },
      { silentProgress: true, __errorLog: true },
    )
    .catch(() => {});
}

const shortUrl = (url) => {
  try {
    const u = new URL(url, window.location.href);
    return u.pathname;
  } catch (e) {
    return String(url || "");
  }
};

let installed = false;
export function installErrorLogger() {
  if (installed) return;
  installed = true;

  // the pages' own error posts: add page / user, remember them for de-duplication
  axios.interceptors.request.use((config) => {
    if (isErrorLogRequest(config) && !config.__errorLog) {
      const body = config.data && typeof config.data === "object" && !(config.data instanceof FormData) ? config.data : null;
      if (body) {
        const user = currentUser();
        // the failed API call behind this error (lets the server check later that the API works again)
        const msg = String(body.ErrorMessage ?? "");
        const failure = [...recentFailures].reverse().find((f) => f.msg === msg && Date.now() - f.t < 10000);
        config.data = {
          ApplicationType: "WEB",
          PageUrl: pageUrl(),
          UserName: user.UserName,
          UserRole: user.UserRole,
          ...(failure ? { ApiUrl: failure.url, HttpStatus: failure.status } : {}),
          ...body,
          ErrorMessage: String(body.ErrorMessage ?? "Unknown error").slice(0, 1000),
        };
        recentPageLogs.push({ msg: String(body.ErrorMessage ?? ""), t: Date.now() });
        if (recentPageLogs.length > 50) recentPageLogs.shift();
      }
      config.silentProgress = true;
    }
    return config;
  });

  // every failed API call
  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      const config = error?.config || {};
      if (!axios.isCancel(error) && !config.__errorLog && !isErrorLogRequest(config) && !config.skipErrorLog) {
        const failedAt = Date.now();
        const status = error.response?.status;
        const serverMsg = error.response?.data?.message;
        const method = (config.method || "get").toUpperCase();
        const path = shortUrl(config.url);
        recentFailures.push({
          msg: error.message,
          t: failedAt,
          url: String(config.url || "").slice(0, 300),
          status: status ? String(status) : error.code || "NETWORK",
        });
        if (recentFailures.length > 30) recentFailures.shift();
        setTimeout(() => {
          // the page logged this error itself (with its form / function name)
          if (recentPageLogs.some((p) => p.t >= failedAt - 100 && p.msg === error.message)) return;
          let details = "";
          try {
            const data = error.response?.data;
            details = typeof data === "string" ? data : JSON.stringify(data ?? "");
            if (config.data && method !== "GET") {
              const sent = typeof config.data === "string" ? config.data : "[form data]";
              details += `\n\nRequest body: ${sent.replace(/("?(Password|password|NewPassword|CurrentPassword|token)"?\s*:\s*)"[^"]*"/g, '$1"***"')}`;
            }
          } catch (e) {
            // ignore
          }
          logClientError({
            ErrorMessage: serverMsg && serverMsg !== error.message ? `${error.message}: ${serverMsg}` : error.message || "Request failed",
            FormName: window.location.pathname.slice(0, 50),
            FunctionName: `${method} ${path}`.slice(0, 200),
            ApiUrl: String(config.url || "").slice(0, 300),
            HttpStatus: status ? String(status) : error.code || "NETWORK",
            LineNo: details.slice(0, 5000),
          });
        }, PAGE_LOG_WAIT);
      }
      return Promise.reject(error);
    },
  );

  // JavaScript errors
  window.addEventListener("error", (event) => {
    const msg = event.message || event.error?.message || "";
    if (!msg || /ResizeObserver loop/i.test(msg)) return;
    logClientError({
      ErrorMessage: msg,
      FormName: window.location.pathname.slice(0, 50),
      FunctionName: `${(event.filename || "").split("/").pop()}:${event.lineno || 0}:${event.colno || 0}`,
      LineNo: event.error?.stack || "",
      Severity: "JS",
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    if (reason?.isAxiosError || axios.isCancel(reason)) return; // failed API calls are logged above
    logClientError({
      ErrorMessage: reason?.message || String(reason),
      FormName: window.location.pathname.slice(0, 50),
      FunctionName: "unhandledrejection",
      LineNo: reason?.stack || "",
      Severity: "JS",
    });
  });
}

// A page that crashes while drawing shows this box instead of a blank screen,
// and the error is stored.
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    logClientError({
      ErrorMessage: error?.message || String(error),
      FormName: window.location.pathname.slice(0, 50),
      FunctionName: "render",
      LineNo: `${error?.stack || ""}\n\nComponent stack:${info?.componentStack || ""}`,
      Severity: "CRASH",
    });
  }

  componentDidUpdate(prevProps) {
    // moving to another page clears the error
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ padding: "80px 20px", textAlign: "center" }}>
        <h4 style={{ color: "#b42318" }}>This page could not be shown</h4>
        <p style={{ color: "#475467" }}>The error was saved in Monitoring &gt; Error Logs.</p>
        <button type="button" className="btn btn-primary me-2" onClick={() => window.location.reload()}>
          Reload page
        </button>
        <button type="button" className="btn btn-light" onClick={() => window.history.back()}>
          Go back
        </button>
      </div>
    );
  }
}
