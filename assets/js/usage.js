// Anonymous usage counts: when someone copies, shares or sends a setup code, the setup page and the code page tell the
// site's Worker (contact-worker/src/event.js) which action it was, the setup, the watch and the page's language, so
// William can see which layouts and fields people choose. Callers pass anonymousCode() from setupcode.js, never the
// code itself: it leaves out the waypoint, which can say where someone lives. No cookie, ID or stored data of any
// kind. Fire and forget: sendBeacon never holds up the page, and any failure is ignored. Only the live site sends, so
// local previews and tests never count. Each action is sent once per code per page visit, so pressing Copy twice
// counts once. Each action also goes to the central usage analytics (i.wwarby.com/s.js, loaded by _layouts/base.html)
// as setup_code with the action and the watch, so visits can be followed to a setup taken. Nothing is sent once the
// visitor has said "Don't count my visits" on the help page (analyticsOptedOut).
export const ENDPOINT = "https://walker-pro-api.wwarby.com/event";
export const LIVE_HOST = "walker-pro.wwarby.com";

// The flag the central analytics script sets when a visitor opts out (wwarby/usage-analytics site/s.js)
export const OPT_OUT_KEY = "usage-analytics-opt-out";

export function analyticsOptedOut() {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

// Turns counting on this browser off or on: through the central script when it has loaded, else the flag itself
export function setAnalyticsOptedOut(out) {
  try {
    if (globalThis.usage) {
      if (out) globalThis.usage.optOut();
      else globalThis.usage.optIn();
    } else if (out) localStorage.setItem(OPT_OUT_KEY, "1");
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    // Private browsing without storage: nothing to remember the choice in
  }
}

const sent = new Set();

export function logUse(action, code, deviceId) {
  try {
    if (location.hostname !== LIVE_HOST || !code || analyticsOptedOut()) return;
    const key = `${action} ${code}`;
    if (sent.has(key)) return;
    sent.add(key);
    globalThis.usage?.track("setup_code", { action, watch: deviceId || "" });
    if (!navigator.sendBeacon) return;
    const body = JSON.stringify({ action, code, device: deviceId || "", lang: document.documentElement.dataset.lang || "en" });
    // text/plain needs no CORS preflight, so the beacon is a single request
    navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain" }));
  } catch {
    // Counting must never get in the way of copying
  }
}
