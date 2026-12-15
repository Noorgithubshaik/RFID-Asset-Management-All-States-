import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";

const SETTINGS_KEY = "RM_AUTO_LOGOUT_SETTINGS";

function AutoLogout() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let timer;
    let disposed = false;
    const role = localStorage.getItem("USER_ROLE");
    const userName = localStorage.getItem("USER_USERNAME");

    if (!userName || !role || role === "SuperAdmin") return undefined;

    const apiHost = localStorage.getItem("API_HOST");
    const apiPort = localStorage.getItem("API_PORT");
    let timeoutMs = 10 * 60 * 1000;
    let enabled = true;

    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      if (!enabled || disposed) return;
      timer = setTimeout(() => {
        if (localStorage.getItem("USER_ROLE") !== "SuperAdmin" &&
            localStorage.getItem("USER_USERNAME")) {
          navigate("/oemlogout", { replace: true, state: { reason: "inactivity" } });
        }
      }, timeoutMs);
    };

    const loadSettings = async () => {
      try {
        const cached = localStorage.getItem(SETTINGS_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Number.isFinite(Number(parsed.timeoutMinutes))) {
            timeoutMs = Math.max(1, Number(parsed.timeoutMinutes)) * 60 * 1000;
          }
          enabled = parsed.enabled !== false;
        }
        if (apiHost && apiPort) {
          const response = await axios.get(
            `http://${apiHost}:${apiPort}/sessionTimeoutRoutes/getSessionTimeout`,
          );
          const data = response.data || {};
          timeoutMs = Math.max(1, Number(data.timeoutMinutes) || 10) * 60 * 1000;
          enabled = data.enabled !== false;
          localStorage.setItem(SETTINGS_KEY, JSON.stringify({
            timeoutMinutes: timeoutMs / 60000,
            enabled,
          }));
        }
      } catch (error) {
        // Keep the cached/default timeout if the settings API is temporarily unavailable.
        console.warn("Unable to load inactivity timeout settings:", error.message);
      }
      if (!disposed) resetTimer();
    };

    const activityEvents = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "click"];
    const onActivity = () => {
      const updated = localStorage.getItem(SETTINGS_KEY);
      if (updated) {
        try {
          const parsed = JSON.parse(updated);
          timeoutMs = Math.max(1, Number(parsed.timeoutMinutes) || 10) * 60 * 1000;
          enabled = parsed.enabled !== false;
        } catch (error) {}
      }
      resetTimer();
    };
    const onSettingsUpdated = () => {
      const updated = localStorage.getItem(SETTINGS_KEY);
      if (updated) {
        try {
          const parsed = JSON.parse(updated);
          timeoutMs = Math.max(1, Number(parsed.timeoutMinutes) || 10) * 60 * 1000;
          enabled = parsed.enabled !== false;
        } catch (error) {}
      }
      resetTimer();
    };
    window.addEventListener("rm-auto-logout-settings-updated", onSettingsUpdated);
    activityEvents.forEach((eventName) =>
      window.addEventListener(eventName, onActivity, { passive: true }),
    );
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") resetTimer();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    loadSettings();

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      activityEvents.forEach((eventName) =>
        window.removeEventListener(eventName, onActivity),
      );
      window.removeEventListener("rm-auto-logout-settings-updated", onSettingsUpdated);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [location.pathname, navigate]);

  return null;
}

export default AutoLogout;
