// Codes holding values nobody would choose: every setting at zero, at its limit and far past it, as a damaged or
// much newer code could. The site must read each as the watch does, and draw it without breaking.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encode, decode } from "../assets/js/setupcode.js";
import { renderWatch } from "../assets/js/watch.js";
import { watchApplies, live } from "./watch.mjs";

// The drawings measure text on a canvas; here every character is a little over half its size wide
globalThis.document ??= {
  createElement: () => ({ getContext: () => ({ font: "", measureText(text) { return { width: String(text).length * 0.56 * (parseFloat(this.font.match(/([\d.]+)px/)?.[1]) || 10) }; } }) }),
};

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalogue = read("../assets/data/catalogue.json");
const devices = read("../assets/data/devices.json");
const standard = decode(read("./fixtures/setup-code-corpus-1.3.json").accepted[0].code, catalogue.setupKeys);
const everyScreen = [...new Map(devices.map((d) => [`${d.width}x${d.height} ${d.premium} ${d.scaledLabels}`, d])).values()];

const ODD = [0, 1, 2, 3, 5, 6, 61, 64, 65, 100, 127, 128, 255, 4096, 4097, 65600, 2 ** 21, 2 ** 28 - 1];

function random(seed) {
  let s = seed >>> 0;
  const next = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  return { below: (n) => Math.floor(next() * n), from: (list) => list[Math.floor(next() * list.length)] };
}

// What a number in a code means for a setting of each type
const as = (type, n) => (type === "boolean" ? n % 2 === 1 : type === "tenths" ? n / 10 : type === "coordinate" ? Number((n / 100000 - 180).toFixed(5)) : n);

test("odd values are read as the watch reads them, and drawn without breaking", () => {
  const r = random(21);
  for (let n = 0; n < 3000; n++) {
    const settings = { ...standard };
    for (const { property, type } of catalogue.setupKeys) if (r.below(3) === 0) settings[property] = as(type, r.from(ODD));
    const code = encode(settings, catalogue.setupKeys);
    const got = decode(code, live.catalogue.setupKeys);
    assert.deepEqual(got, watchApplies(code), code);
    if (!got) continue;
    const device = r.from(everyScreen);
    const svg = renderWatch({
      catalogue, width: device.width, height: device.height, shape: device.shape, scaledLabels: device.scaledLabels, metric: r.below(2) === 1,
      iconBase: "icons/", settings: got, interactive: true, graph: device.premium ? got.graph : 0,
    });
    assert.doesNotMatch(svg, /NaN|undefined|Infinity|\[object/, code);
  }
});
