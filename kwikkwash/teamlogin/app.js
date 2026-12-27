/* KW08: keep previously remembered workspaces; all new access uses the staff portal. */
const APP_PATH = "/kwikkwash/teamlogin/";
const STAFF_URL = "https://app4.vbo.co.in/kwikkwash/staff/";
const TRUSTED_ACCESS_DURATION = 30 * 24 * 60 * 60 * 1000;
const ACCESS_URL_KEY = "kwikkwash_team_access_url";
const ACCESS_TIME_KEY = "kwikkwash_team_access_verified_at";
const STAFF_PREFERRED_KEY = "kwikkwash_staff_portal_preferred";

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
  try { localStorage.removeItem(STAFF_PREFERRED_KEY); } catch {}
  window.history.replaceState({}, "", APP_PATH);
  return true;
}

let deferredInstallPrompt = null;
const statusElement = document.getElementById("status");
const installButton = document.getElementById("install-button");
const installHelp = document.getElementById("install-help");
function setStatus(message, state = "") {
  if (!statusElement) return;
  statusElement.textContent = message;
  if (state) statusElement.dataset.state = state;
  else delete statusElement.dataset.state;
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}
function updateInstallState() {
  if (!isStandalone()) return;
  installButton.disabled = true;
  installButton.querySelector("span").textContent = "Installed on this device";
  installHelp.hidden = true;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installHelp.hidden = true;
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  updateInstallState();
  setStatus("Kwikkwash Team has been installed.");
});

installButton.addEventListener("click", async () => {
  if (isStandalone()) {
    updateInstallState();
    return;
  }

  if (!deferredInstallPrompt) {
    installHelp.hidden = false;
    return;
  }

  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
});


window.addEventListener("DOMContentLoaded", () => {
  const signedOut = consumeLogoutRequest();
  const trustedAccessUrl = signedOut ? null : getTrustedAccess();
  if (trustedAccessUrl) {
    setStatus("Welcome back. Opening your workspace…", "busy");
    window.location.replace(trustedAccessUrl);
    return;
  }

  // Only a previously selected new portal in the installed launcher auto-opens it.
  // This is a navigation preference, never authentication.
  let prefersStaff = false;
  try { prefersStaff = localStorage.getItem(STAFF_PREFERRED_KEY) === "1"; } catch {}
  if (!signedOut && isStandalone() && prefersStaff) {
    window.location.replace(STAFF_URL);
    return;
  }

  if (signedOut) setStatus("You have been signed out. Sign in again when ready.");
  document.getElementById("staff-login").addEventListener("click", () => {
    if (isStandalone()) {
      try { localStorage.setItem(STAFF_PREFERRED_KEY, "1"); } catch {}
    }
  });
  updateInstallState();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register(APP_PATH+"sw.js",{scope:APP_PATH}).catch(()=>{});
  }
});
