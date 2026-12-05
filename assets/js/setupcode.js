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

function fromBase64Url(text) {
  const clean = text.replace(/\s+/g, "").replace(/=+$/, "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

// settings: { property: number or boolean }. Tenths values (goals) are stored as 10x their value. setupKeys: catalogue.setupKeys, in the order to write them.
export function encode(settings, setupKeys) {
  const bytes = [VERSION];
  for (const { key, property, type } of setupKeys) {
    if (!(property in settings)) continue;
    const value = settings[property];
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

// Returns the settings in a code, or null when it isn't a valid Walker Pro code. Unknown keys are skipped.
export function decode(code, setupKeys) {
  let data;
  try {
    data = fromBase64Url(code.trim());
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
      if (i >= data.length - 1) return null;
      const byte = data[i++];
      value += (byte & 0x7f) * 2 ** shift;
      shift += 7;
      if (!(byte & 0x80)) break;
    }
    const known = byKey.get(key);
    if (known) {
      settings[known.property] = known.type === "boolean" ? value !== 0
        : known.type === "tenths" ? value / 10
        : known.type === "coordinate" ? Math.round((value / 100000 - 180) * 100000) / 100000
        : value;
    }
  }
  return settings;
}
