// Sends the login token with every call to our API server, for all pages:
//   Authorization: Bearer <AUTH_TOKEN>
// - axios calls (most pages)
// - jQuery / DataTables "ajax" calls (the list pages)
// The server checks it (controllers/ApiAuth.js, Profiles > Settings > API login check).
// When the server says the login is no longer valid (401 LOGIN_REQUIRED), the user is
// sent to the sign in page once.
import axios from "axios";
import $ from "jquery";
import { currentState } from "./stateConfig.js";

const tokenNow = () => localStorage.getItem("AUTH_TOKEN") || "";

// The state picked on the sign-in screen (common/stateConfig.js). The server keeps
// every state's data apart using this header.
const STATE_HEADER = "X-State-Code";
const stateNow = () => currentState().code;

// only our own API server gets the token (never other websites)
const isOurApi = (url) => {
  const host = localStorage.getItem("API_HOST");
  const port = localStorage.getItem("API_PORT");
  if (!host || typeof url !== "string") return false;
  return url.startsWith(`http://${host}:${port}/`) || url.startsWith(`https://${host}:${port}/`) ||
    url.startsWith(`http://${host}/`) || url.startsWith(`https://${host}/`);
};

let sendingToLogin = false;
const loginExpired = () => {
  if (sendingToLogin) return;
  const path = window.location.pathname;
  if (path === "/" || path === "/oemlogout") return; // already signing in / out
  sendingToLogin = true;
  window.location.assign("/oemlogout");
};

const isLoginRequired = (status, data) => status === 401 && data && data.code === "LOGIN_REQUIRED";

let installed = false;
export function installApiToken() {
  if (installed) return;
  installed = true;

  // axios
  axios.interceptors.request.use((config) => {
    if (isOurApi(config.url)) {
      config.headers = config.headers || {};
      // a call may pass its own state (the logout page does)
      const has = typeof config.headers.get === "function" ? config.headers.get(STATE_HEADER) : config.headers[STATE_HEADER];
      if (!has) {
        if (typeof config.headers.set === "function") config.headers.set(STATE_HEADER, stateNow());
        else config.headers[STATE_HEADER] = stateNow();
      }
    }
    const token = tokenNow();
    if (token && isOurApi(config.url)) {
      config.headers = config.headers || {};
      const has = typeof config.headers.get === "function" ? config.headers.get("Authorization") : config.headers.Authorization;
      if (!has) {
        if (typeof config.headers.set === "function") config.headers.set("Authorization", `Bearer ${token}`);
        else config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  });
  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      if (isLoginRequired(error?.response?.status, error?.response?.data)) loginExpired();
      return Promise.reject(error);
    },
  );

  // jQuery (DataTables). Also the global copy loaded by the template scripts, if it is another one.
  const jqs = [$];
  if (typeof window !== "undefined" && window.jQuery && window.jQuery !== $) jqs.push(window.jQuery);
  jqs.forEach((jq) => {
    if (!jq || typeof jq.ajaxPrefilter !== "function") return;
    jq.ajaxPrefilter((options, original, jqXHR) => {
      if (isOurApi(options.url)) jqXHR.setRequestHeader(STATE_HEADER, stateNow());
      const token = tokenNow();
      if (token && isOurApi(options.url)) jqXHR.setRequestHeader("Authorization", `Bearer ${token}`);
    });
    jq(document).ajaxError((event, jqXHR) => {
      if (isLoginRequired(jqXHR && jqXHR.status, jqXHR && jqXHR.responseJSON)) loginExpired();
    });
  });
}
