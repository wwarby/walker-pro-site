// Getting a setup code from the computer it was made on to the phone that applies it: a link to the code page,
// which carries the code in the part of the address after "#" (browsers never send that part with the request), and a
// QR code of it. The code page does count its own opening, without anything personal (usage.js).
import qrcode from "./vendor/qrcode.mjs";
import { base } from "./i18n.js";

// In the page's own language: /code/ for English, /de/code/ for German
const codePage = new URL(`${base}/code/`, location.origin);

// The code page's address for a code, with the watch it was made for so the page can draw the same screen
export function codeLink(code, deviceId) {
  const params = new URLSearchParams({ c: code });
  if (deviceId) params.set("w", deviceId);
  return `${codePage.href}#${params}`;
}

// Reads a code page address: { code, deviceId }, from "#c=...&w=..." or a bare "#CODE"
export function readLink(hash = location.hash) {
  let raw = hash.replace(/^#/, "");
  if (!raw) return { code: "", deviceId: "" };
  // Not just any "=": a code can carry its own at the end, as padding
  const isLink = () => /(^|&)[cw]=/.test(raw);
  if (!isLink()) {
    // A bare code, or a link whose "=" and "&" a messaging app wrote as %3D and %26
    try {
      raw = decodeURIComponent(raw);
    } catch {
      // A stray "%": not a code, and the page says so
    }
    if (!isLink()) return { code: raw, deviceId: "" };
  }
  const params = new URLSearchParams(raw);
  return { code: params.get("c") || "", deviceId: params.get("w") || "" };
}

// An SVG QR code: dark modules on white with the standard quiet zone, so any phone camera reads it
export function qrSvg(text, label) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 4;
  let path = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  const size = n + quiet * 2;
  return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}
