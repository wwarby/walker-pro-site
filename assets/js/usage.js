// Anonymous usage counts: when someone copies, shares or sends a setup code, the setup page and the code page tell the
// site's Worker (contact-worker/src/event.js) which action it was, the setup, the watch and the page's language, so
// William can see which layouts and fields people choose. Callers pass anonymousCode() from setupcode.js, never the
// code itself: it leaves out the waypoint, which can say where someone lives. No cookie, ID or stored data of any
// kind. Fire and forget: sendBeacon never holds up the page, and any failure is ignored. Only the live site sends, so
// local previews and tests never count. Each action is sent once per code per page visit, so pressing Copy twice
// counts once.
export const ENDPOINT = "https://walker-pro-api.wwarby.com/event";
export const LIVE_HOST = "walker-pro.wwarby.com";

const sent = new Set();

export function logUse(action, code, deviceId) {
  try {
    if (location.hostname !== LIVE_HOST || !code || !navigator.sendBeacon) return;
    const key = `${action} ${code}`;
    if (sent.has(key)) return;
    sent.add(key);
    const body = JSON.stringify({ action, code, device: deviceId || "", lang: document.documentElement.dataset.lang || "en" });
    // text/plain needs no CORS preflight, so the beacon is a single request
    navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain" }));
  } catch {
    // Counting must never get in the way of copying
  }
}
