// Walker Pro setup codes. Must produce the same bytes as scripts/setup_code.py in the app repo and be read
// by source/SetupCode.mc on the watch: a version byte, then key/varint pairs, then a CRC-8 (poly 0x07), all
// as URL-safe base64 without padding.

export const VERSION = 1;

export function crc8(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc;
}

function varint(value, out) {
  value = Math.max(0, Math.floor(value));
  do {
    let byte = value & 0x7f;
    value = Math.floor(value / 128);
    out.push(value ? byte | 0x80 : byte);
  } while (value);
}

function toBase64Url(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Anything that can't be part of a code is dropped, as the watch does: spaces before or after it, line breaks,
// non-breaking and zero-width spaces, and quotes that copying from a chat or a web page can add
function fromBase64Url(text) {
  const clean = text.replace(/[^A-Za-z0-9+/_-]/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

// settings: { property: number or boolean }. Colours at 0 (their default) are left out, as the watch writes them. Tenths values (goals) are stored as 10x their value. setupKeys: catalogue.setupKeys, in the order to write them.
export function encode(settings, setupKeys) {
  const bytes = [VERSION];
  for (const { key, property, type } of setupKeys) {
    if (!(property in settings)) continue;
    const value = settings[property];
    // A colour at its default (0) is left out, so a screen with no colours chosen keeps the code it always had
    if (type === "colour" && !Number(value)) continue;
    bytes.push(key);
    const number = type === "boolean" ? (value ? 1 : 0)
      : type === "tenths" ? Math.round(Number(value) * 10)
      : type === "coordinate" ? Math.round((Number(value) + 180) * 100000)
      : Number(value);
    varint(number, bytes);
  }
  bytes.push(crc8(bytes));
  return toBase64Url(bytes);
}

// What was remembered from an earlier visit, less anything a code can't carry (damaged, or written by another version
// of this page), so it can never make a code the watch turns down
export function usable(saved, setupKeys) {
  const kept = {};
  for (const { property, type } of setupKeys) {
    const value = saved?.[property];
    if (type === "boolean" && typeof value === "boolean") kept[property] = value;
    if (typeof value !== "number") continue;
    const number = type === "tenths" ? Math.round(value * 10) : type === "coordinate" ? Math.round((value + 180) * 100000) : value;
    if (Number.isInteger(number) && number >= 0 && number < 2 ** 28) kept[property] = value;
  }
  return kept;
}

// The watch only takes a code that sets at least the settings there were at launch, each once, so a code cut
// short or two codes pasted together are turned down there and here alike (LAUNCH_KEYS in SetupCode.mc)
export const LAUNCH_KEYS = 44;

// Returns the whole setup a code means, or null when it isn't a valid Walker Pro code. Unknown keys (from a newer
// site) are skipped, and a setting the code doesn't carry (the code is older than the setting) takes its absent
// value, as on the watch, so a code means the same screen everywhere and for ever (tests/setupcode.test.mjs). A
// share link (…/code/#c=CODE&w=…) is read for its code, as the watch does.
export function decode(code, setupKeys) {
  let text = String(code);
  const link = text.indexOf("c=");
  if (link >= 0) {
    text = text.slice(link + 2);
    const end = text.indexOf("&");
    if (end >= 0) text = text.slice(0, end);
  }
  let data;
  try {
    data = fromBase64Url(text.trim());
  } catch {
    return null;
  }
  if (data.length < 2 || data[0] !== VERSION || crc8(data.slice(0, -1)) !== data[data.length - 1]) {
    return null;
  }
  const byKey = new Map(setupKeys.map((k) => [k.key, k]));
  const settings = {};
  let i = 1;
  while (i < data.length - 1) {
    const key = data[i++];
    let value = 0;
    let shift = 0;
    for (;;) {
      if (i >= data.length - 1 || shift > 21) return null;
      const byte = data[i++];
      value += (byte & 0x7f) * 2 ** shift;
      shift += 7;
      if (!(byte & 0x80)) break;
    }
    const known = byKey.get(key);
    if (known) {
      if (known.property in settings) return null;
      settings[known.property] = known.type === "boolean" ? value !== 0
        : known.type === "tenths" ? value / 10
        : known.type === "coordinate" ? Math.round((value / 100000 - 180) * 100000) / 100000
        : value;
    }
  }
  if (Object.keys(settings).length < LAUNCH_KEYS) return null;
  for (const { property, absent } of setupKeys) if (!(property in settings)) settings[property] = absent;
  return settings;
}

// Settings that can say where someone lives or goes: the waypoint a walk is heading for
export const PRIVATE_PROPERTIES = ["waypointLat", "waypointLon"];
// Settings the usage code leaves out when off (anonymousCode)
const UNCOUNTED_WHEN_OFF = ["lineIcons"];

// The code for counting usage (assets/js/usage.js and the site's Worker): the same setup with the waypoint set to 0, 0,
// written the one canonical way, so a code, a share link and a code with stray spaces count as the same setup
export function anonymousCode(settings, setupKeys) {
  const redacted = { ...settings };
  for (const property of PRIVATE_PROPERTIES) if (property in redacted) redacted[property] = 0;
  // Settings added since usage was first counted are left out at 0, their absent value, so a setup that doesn't use
  // them is stored as the same code it always was (reports count distinct codes)
  for (const property of UNCOUNTED_WHEN_OFF) if (property in redacted && !Number(redacted[property])) delete redacted[property];
  return encode(redacted, setupKeys);
}
