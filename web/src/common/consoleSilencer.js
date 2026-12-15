// Browser console on / off for every page (Profiles > Settings > Browser console).
// The switch is saved on the server (settings.ConsoleSilent) so it is the same for all
// users; the last value is also kept in this browser so it applies from the first line.
//
// Silent = console.log / info / debug / warn / error / table / trace / dir print nothing.
// Errors are still saved to Monitoring > Error Logs (errorLogger.js does not use the console).
// NOTE: the browser's own network list (Network tab, "XHR" / "Requests" lines in the
// console) is written by the browser itself and cannot be hidden by any web page.
import axios from "axios";

const KEY = "CONSOLE_SILENT";
const METHODS = ["log", "info", "debug", "warn", "error", "table", "trace", "dir", "dirxml", "group", "groupCollapsed", "groupEnd", "count", "time", "timeEnd", "timeLog", "assert"];
const original = {};
METHODS.forEach((m) => {
  if (typeof console[m] === "function") original[m] = console[m].bind(console);
});
const noop = () => {};

let silent = false;

export const isConsoleSilent = () => silent;

export function applyConsoleMode(on) {
  silent = !!on;
  METHODS.forEach((m) => {
    if (!original[m]) return;
    console[m] = silent ? noop : original[m];
  });
  try {
    localStorage.setItem(KEY, silent ? "1" : "0");
  } catch (e) {
    // ignore
  }
}

// read the saved value from the server and apply it (never throws)
export async function refreshConsoleMode() {
  const host = localStorage.getItem("API_HOST");
  const port = localStorage.getItem("API_PORT");
  if (!host) return;
  try {
    const r = await axios.get(`http://${host}:${port}/settingsRoutes/getConsoleMode`, {
      silentProgress: true,
      skipErrorLog: true,
    });
    if (typeof r.data?.ConsoleSilent === "boolean") applyConsoleMode(r.data.ConsoleSilent);
  } catch (e) {
    // API not there yet: keep the last value
  }
}

// applied as soon as this file loads (it is the first import of index.js), so
// even messages printed while the other files load follow the switch
try {
  applyConsoleMode(localStorage.getItem(KEY) === "1");
} catch (e) {
  // ignore
}

// at start-up: then ask the server for the current value
export function installConsoleSilencer() {
  refreshConsoleMode();
}
