// The watch drawings on the setup, code and home pages: every watch, layout, field and choice draws without an error,
// every icon it asks for exists, and every place can be tapped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { renderWatch, effectiveLayout } from "../assets/js/watch.js";
import { formatValue, iconFile } from "../assets/js/fields.js";
import { decode } from "../assets/js/setupcode.js";

// The drawings measure text on a canvas; here every character is a little over half its size wide
globalThis.document ??= {
  createElement: () => ({ getContext: () => ({ font: "", measureText(text) { return { width: String(text).length * 0.56 * (parseFloat(this.font.match(/([\d.]+)px/)?.[1]) || 10) }; } }) }),
};

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalogue = read("../assets/data/catalogue.json");
const devices = read("../assets/data/devices.json");
const icons = new Set(readdirSync(new URL("../assets/icons/", import.meta.url)));
const standard = decode(read("./fixtures/setup-code-corpus-1.3.json").accepted[0].code, catalogue.setupKeys);
const everyScreen = [...new Map(devices.map((d) => [`${d.width}x${d.height} ${d.premium} ${d.scaledLabels}`, d])).values()];

function draw(device, settings, extra = {}) {
  const svg = renderWatch({
    catalogue, width: device.width, height: device.height, shape: device.shape, scaledLabels: device.scaledLabels, metric: true,
    iconBase: "icons/", settings: { ...standard, ...settings }, interactive: true, graph: device.premium ? settings.graph ?? 0 : 0, ...extra,
  });
  assert.match(svg, /^\s*<svg/);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|\[object/, JSON.stringify(settings));
  for (const [, file] of svg.matchAll(/href="icons\/([^"]+)"/g)) assert.ok(icons.has(file), `no icon ${file}`);
  return svg;
}

const placesOf = (device, layoutId) => {
  const places = ["top", "bottom"];
  for (const band of effectiveLayout(catalogue, layoutId, device.width).bands) {
    for (const slot of band.slots) places.push(`s${slot}`, ...(band.kind === "small" ? [`t${slot}`] : []));
  }
  return places;
};

test("every layout draws on every watch, with every place there to tap", () => {
  for (const device of devices) {
    for (const { id, key } of catalogue.layouts) {
      const svg = draw(device, { layout: id });
      const targets = new Set([...svg.matchAll(/data-target="([^"]+)"/g)].map((m) => m[1]));
      for (const place of placesOf(device, id)) assert.ok(targets.has(place), `${device.id}, ${key}: ${place}`);
    }
  }
});

test("every field draws in every place, with an icon and a sample value", () => {
  const big = devices.find((d) => d.width >= 454 && d.premium);
  const small = devices.find((d) => d.width === 218);
  for (const field of catalogue.fields) {
    assert.ok(icons.has(iconFile(field)), `${field.key} has no icon`);
    for (const metric of [true, false]) assert.doesNotMatch(String(formatValue(field.key, metric)), /undefined|NaN/, field.key);
    const everywhere = Object.fromEntries(catalogue.colours.places.map((p) => [p, field.id]));
    for (const { id } of catalogue.layouts) for (const device of [big, small]) for (const metric of [true, false]) draw(device, { ...everywhere, layout: id }, { metric });
  }
});

test("every sample value is written for its field", () => {
  const blank = catalogue.fields.filter((f) => !String(formatValue(f.key, true) ?? "").trim() && !/^BATTERY/.test(f.key));
  assert.deepEqual(blank.map((f) => f.key), []);
});

test("every bar, ring, graph, label choice and empty place draws on every size of screen", () => {
  const empty = Object.fromEntries(catalogue.colours.places.filter((p) => p !== "top").map((p) => [p, 0]));
  for (const device of everyScreen) {
    for (const { id } of catalogue.layouts) {
      for (const { id: measure } of catalogue.progress) draw(device, { layout: id, progress: measure, progress2: measure, ring: measure, ring2: measure });
      for (const { id: graph } of catalogue.graphs) draw(device, { layout: id, graph });
      for (const choice of [0, 1, 2, 3]) draw(device, { layout: id, labels: parseInt(String(choice).repeat(13), 4), lineIcons: choice });
      draw(device, { layout: id, ...empty });
    }
  }
});

test("a code with values nothing knows still draws", () => {
  for (const device of everyScreen) {
    for (const wild of [250, 2 ** 28 - 1]) {
      draw(device, { layout: wild, top: wild, s3: wild, t6: wild, bottom: wild, progress: wild, ring: wild, graph: wild, labels: wild, units: wild, topColour: wild, topRgb: wild });
    }
  }
});

test("the watch list is sound", () => {
  assert.ok(devices.length >= 93, "watches have gone missing from the list");
  assert.equal(new Set(devices.map((d) => d.id)).size, devices.length);
  for (const d of devices) {
    assert.ok(d.name && d.width >= 200 && d.height >= d.width, d.id);
    assert.ok(["round", "rectangle"].includes(d.shape) && [64, 65536].includes(d.colours), d.id);
    for (const flag of ["amoled", "premium", "workout", "scaledLabels"]) assert.equal(typeof d[flag], "boolean", `${d.id} ${flag}`);
  }
  // The watch the pages fall back to, and codes shared with a watch in the link keep finding it
  assert.ok(devices.some((d) => d.id === "fenix7"));
});
