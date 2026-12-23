// The watch's side of a setup code, written again from the watch app's own source (walker-pro source/SetupCode.mc,
// SettingsManager.mc, WalkerLayout.mc and Theme.mc) and sharing no code with the site. The tests read every code the
// site makes with this, so a change to the site that the watch would read differently fails even when the site still
// agrees with itself. Never import the site's scripts here, and never change it to suit the site: it changes only
// when the watch app does.
//
// catalogue: a frozen one from tests/fixtures (catalogue-<version>.json), the ids that release of the watch knows.
import { readFileSync, readdirSync } from "node:fs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

const byVersion = (a, b) => a.major - b.major || a.minor - b.minor;
export const releases = readdirSync(new URL("./fixtures/", import.meta.url))
  .map((name) => name.match(/^catalogue-(\d+)\.(\d+)\.json$/))
  .filter(Boolean)
  .map(([file, major, minor]) => ({ version: `${major}.${minor}`, major: Number(major), minor: Number(minor), catalogue: read(`./fixtures/${file}`) }))
  // 1.0's file is a plain list of ids, without what reading a code needs: tests/setupcode.test.mjs checks it
  .filter(({ catalogue }) => Array.isArray(catalogue.fields))
  .sort(byVersion);
// The newest watch release whose ids are frozen: what the watch app in the store understands
export const live = releases.at(-1);

const VERSION = 1;
const LAUNCH_KEYS = 44;

function crc8(bytes, count) {
  let crc = 0;
  for (let i = 0; i < count; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

// SetupCode.decode: a share link is read for its code, then everything that can't be part of a code is dropped
function bytesOf(text) {
  const start = text.indexOf("c=");
  if (start >= 0) {
    text = text.slice(start + 2);
    const end = text.indexOf("&");
    if (end >= 0) text = text.slice(0, end);
  }
  const clean = [...text].filter((c) => /[A-Za-z0-9+/_-]/.test(c)).join("");
  if (clean.length % 4 === 1) return null;
  return [...Buffer.from(clean, "base64url")];
}

// SetupCode.parse and apply: every setting the watch ends up with as its raw number, or null for a code it turns down
export function watchApplies(code, catalogue = live.catalogue) {
  const bytes = bytesOf(code);
  if (!bytes || bytes.length < 2 || bytes[0] !== VERSION) return null;
  const end = bytes.length - 1;
  if (crc8(bytes, end) !== bytes[end]) return null;
  const table = new Map(catalogue.setupKeys.map((k) => [k.key, k]));
  const raw = {};
  let i = 1;
  while (i < end) {
    const key = bytes[i++];
    let value = 0;
    let shift = 0;
    let more = true;
    while (more) {
      if (i >= end || shift > 21) return null;
      value |= (bytes[i] & 0x7f) << shift;
      more = (bytes[i++] & 0x80) !== 0;
      shift += 7;
    }
    const setting = table.get(key);
    if (!setting) continue;
    if (setting.property in raw) return null;
    raw[setting.property] = value;
  }
  if (Object.keys(raw).length < LAUNCH_KEYS) return null;
  const settings = {};
  for (const { property, type, absent } of catalogue.setupKeys) {
    if (!(property in raw)) settings[property] = absent;
    else if (type === "boolean") settings[property] = raw[property] !== 0;
    else if (type === "tenths") settings[property] = raw[property] / 10;
    else if (type === "coordinate") settings[property] = Number((raw[property] / 100000 - 180).toFixed(5));
    else settings[property] = raw[property];
  }
  return settings;
}

const hex = (value) => `#${value.toString(16).padStart(6, "0")}`;

// Theme.colour, or null for the default
function colour(value, rgb) {
  if (rgb >= 1 && rgb <= 0x1000) {
    const t = rgb - 1;
    return hex(((t >> 8) & 15) * 0x110000 + ((t >> 4) & 15) * 0x1100 + (t & 15) * 0x11);
  }
  if (value >= 1 && value <= 64) {
    const i = value - 1;
    return hex(((i >> 4) & 3) * 0x550000 + ((i >> 2) & 3) * 0x5500 + (i & 3) * 0x55);
  }
  if (value >= 65 && value <= 65 + 0xffff) {
    const c = value - 65;
    const [r, g, b] = [c >> 11, (c >> 5) & 63, c & 31];
    return hex((((r << 3) | (r >> 2)) << 16) | (((g << 2) | (g >> 4)) << 8) | ((b << 3) | (b >> 2)));
  }
  return null;
}

// SettingsManager.reload and WalkerLayout: the screen this watch draws for a code, or null when it says "Setup code not
// recognised". device: a watch from assets/data/devices.json
export function watchShows(code, device, catalogue = live.catalogue) {
  const s = watchApplies(code, catalogue);
  if (!s) return null;
  const within = (value, low, high, fallback) => (value >= low && value <= high ? value : fallback);
  const fields = new Map(catalogue.fields.map((f) => [f.id, f.key]));
  const field = (place) => fields.get(s[place]) ?? null;
  let id = within(s.layout, 0, catalogue.layouts.length - 1, 0);
  while (id > 0 && device.width < catalogue.layouts[id].minWidth) id = catalogue.layouts[id].fallback;
  const layout = catalogue.layouts[id];
  const places = { top: field("top") };
  for (const band of layout.bands) {
    for (const slot of band.slots) {
      places[`s${slot}`] = field(`s${slot}`);
      if (band.kind === "small" && `t${slot}` in s) places[`t${slot}`] = field(`t${slot}`);
    }
  }
  places.bottom = field("bottom");
  const bar = (name) => ({ measure: within(s[name], 0, catalogue.progress.length - 1, 0), goal: s[`${name}Goal`] });
  return {
    layout: layout.key,
    places,
    colours: Object.fromEntries(Object.keys(places).map((p) => [p, colour(s[`${p}Colour`] ?? 0, s[`${p}Rgb`] ?? 0)])),
    beside: Object.fromEntries(layout.bands.flatMap((b) => b.slots).map((slot) => [slot, (s.labels >> (2 * (slot - 1))) & 3])),
    bars: { progress: bar("progress"), progress2: bar("progress2"), ring: bar("ring"), ring2: bar("ring2") },
    graph: device.premium ? within(s.graph, 0, catalogue.graphs.length - 1, 0) : 0,
    intervals: [within(s.intervalRounds, 0, 99, 0), within(s.intervalBrisk, 1, 60, 3), within(s.intervalEasy, 1, 60, 3)],
    targets: Object.fromEntries(catalogue.targets.map((t) => [t.property, t.property === "zoneThreshold" ? within(s[t.property], 0, 5, 3) : s[t.property]])),
    options: {
      units: s.units, paceAveraging: within(s.paceAveraging, 0, 60, 5), hrAveraging: within(s.hrAveraging, 0, 60, 0),
      showHrZone: s.showHrZone, lineIcons: s.lineIcons ?? 0, secondLineShade: s.secondLineShade ?? 1,
    },
  };
}
