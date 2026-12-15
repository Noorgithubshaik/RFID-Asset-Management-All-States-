// Backend address used by every page. Change it only here.
// It is written to localStorage as soon as the app loads (this is the first import
// of index.js), so an old value saved by an earlier session is always replaced.
export const API_HOST = "localhost";
//export const API_HOST = "infant.calonev.com";

export const API_PORT = "5055";

try {
  localStorage.setItem("API_HOST", API_HOST);
  localStorage.setItem("API_PORT", API_PORT);
} catch (e) {
  // ignore (storage blocked)
}
