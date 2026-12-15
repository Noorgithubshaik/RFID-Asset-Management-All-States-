// Page messages shown at the top of the screen (instead of the browser alert box).
//
//   import { notify } from "../../common/notify.js";
//   notify.success("Role Admin added successfully");
//   notify.error("Unable to delete the role");
//   notify.warning("Mobile No already exists");
//
// <NotifyHost /> is mounted once in index.js. Messages stay on screen when the
// page changes, so a page can show a message and then navigate away.
import React, { useEffect, useRef, useState } from "react";

const listeners = new Set();
let nextId = 1;

const DEFAULT_TIMEOUT = { success: 3000, info: 4000, warning: 5000, error: 6000 };
const TITLES = { success: "Success", info: "Information", warning: "Warning", error: "Failed" };
const ICONS = {
  success: "fa-check-circle",
  info: "fa-info-circle",
  warning: "fa-exclamation-triangle",
  error: "fa-times-circle",
};

export function notify(type, text, options = {}) {
  const kind = DEFAULT_TIMEOUT[type] ? type : "info";
  const item = {
    id: nextId++,
    type: kind,
    title: options.title || TITLES[kind],
    text: String(text ?? ""),
    timeout: options.timeout ?? DEFAULT_TIMEOUT[kind],
  };
  listeners.forEach((fn) => fn(item));
}
notify.success = (text, options) => notify("success", text, options);
notify.error = (text, options) => notify("error", text, options);
notify.warning = (text, options) => notify("warning", text, options);
notify.info = (text, options) => notify("info", text, options);

// message from a failed request, for notify.error(...)
export function errorText(ex, fallback = "Something went wrong. Please try again.") {
  if (!ex) return fallback;
  if (ex.response?.data?.message) return ex.response.data.message;
  if (ex.response?.status === 404) return `${fallback} (API not found on the server)`;
  if (ex.message === "Network Error") return `${fallback} (server not reachable)`;
  return fallback;
}

const styles = `
  .rm-notify-wrap { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); z-index: 2000;
    width: min(460px, calc(100vw - 24px)); display: flex; flex-direction: column; gap: 10px; pointer-events: none; }
  .rm-notify { pointer-events: auto; background: #fff; border-radius: 8px; box-shadow: 0 10px 30px rgba(16,24,40,.18);
    border: 1px solid #e9ecef; border-top: 4px solid var(--rm-c); overflow: hidden; animation: rm-notify-in .18s ease-out; }
  .rm-notify-head { display: flex; align-items: center; gap: 10px; padding: 12px 14px 4px; }
  .rm-notify-head i.rm-ic { color: var(--rm-c); font-size: 22px; }
  .rm-notify-title { font-weight: 600; font-size: 15px; color: #1f2937; flex: 1; }
  .rm-notify-close { background: none; border: none; color: #6b7280; font-size: 18px; line-height: 1; padding: 2px 6px; cursor: pointer; }
  .rm-notify-close:hover { color: #111827; }
  .rm-notify-body { padding: 0 14px 12px 46px; font-size: 13.5px; color: #374151; white-space: pre-line; word-break: break-word; }
  .rm-notify-foot { display: flex; justify-content: flex-end; padding: 0 14px 12px; }
  .rm-notify.success { --rm-c: #12b76a; }
  .rm-notify.info { --rm-c: #2e90fa; }
  .rm-notify.warning { --rm-c: #f79009; }
  .rm-notify.error { --rm-c: #f04438; }
  @keyframes rm-notify-in { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: none; } }
`;

export function NotifyHost() {
  const [items, setItems] = useState([]);
  const timers = useRef(new Map());

  const remove = (id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setItems((list) => list.filter((m) => m.id !== id));
  };

  useEffect(() => {
    const add = (item) => {
      // the same text twice in a row only shows once
      setItems((list) => [...list.filter((m) => m.text !== item.text), item].slice(-3));
      if (item.timeout > 0) timers.current.set(item.id, setTimeout(() => remove(item.id), item.timeout));
    };
    listeners.add(add);
    const map = timers.current;
    return () => {
      listeners.delete(add);
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  if (items.length === 0) return null;
  return (
    <>
      <style>{styles}</style>
      <div className="rm-notify-wrap">
        {items.map((m) => (
          <div key={m.id} className={`rm-notify ${m.type}`} role={m.type === "error" ? "alert" : "status"}>
            <div className="rm-notify-head">
              <i className={`fa ${ICONS[m.type]} rm-ic`}></i>
              <div className="rm-notify-title">{m.title}</div>
              <button type="button" className="rm-notify-close" aria-label="Close" onClick={() => remove(m.id)}>
                &times;
              </button>
            </div>
            <div className="rm-notify-body">{m.text}</div>
            <div className="rm-notify-foot">
              <button type="button" className="btn btn-sm btn-primary px-3" onClick={() => remove(m.id)}>
                OK
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
