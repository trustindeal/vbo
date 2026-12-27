/* KW08: keep previously remembered workspaces; all new access uses the staff portal. */
const APP_PATH = "/kwikkwash/teamlogin/";
const STAFF_URL = "https://app4.vbo.co.in/kwikkwash/staff/";
const TRUSTED_ACCESS_DURATION = 30 * 24 * 60 * 60 * 1000;
const ACCESS_URL_KEY = "kwikkwash_team_access_url";
const ACCESS_TIME_KEY = "kwikkwash_team_access_verified_at";

function clearTrustedAccess() {
  try {
    localStorage.removeItem(ACCESS_URL_KEY);
    localStorage.removeItem(ACCESS_TIME_KEY);
  } catch {}
}
function isSafeDestination(value) {
  try { return new URL(value).protocol === "https:"; }
  catch { return false; }
}
function getTrustedAccess() {
  try {
    const url = localStorage.getItem(ACCESS_URL_KEY);
    const verifiedAt = Number(localStorage.getItem(ACCESS_TIME_KEY));
    const isFresh = Number.isFinite(verifiedAt) && Date.now() - verifiedAt < TRUSTED_ACCESS_DURATION;
    if (url && isFresh && isSafeDestination(url)) return url;
    clearTrustedAccess();
  } catch {}
  return null;
}
function consumeLogoutRequest() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("logout") !== "1" && params.get("signed_out") !== "1") return false;
  clearTrustedAccess();
  window.history.replaceState({}, "", APP_PATH);
  return true;
}
window.addEventListener("DOMContentLoaded", () => {
  const signedOut = consumeLogoutRequest();
  const trustedAccessUrl = signedOut ? null : getTrustedAccess();
  const status = document.getElementById("status");
  if (status) {
    status.textContent = trustedAccessUrl ? "Welcome back. Opening your workspace…" : "Opening secure staff login…";
    status.dataset.state = "busy";
  }
  // Do not force a service worker change, clear caches, or reset existing sessions.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register(APP_PATH+"sw.js",{scope:APP_PATH}).catch(()=>{});
  }
  window.location.replace(trustedAccessUrl || STAFF_URL);
});
