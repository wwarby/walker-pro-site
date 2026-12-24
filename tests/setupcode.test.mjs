// Setup codes stay readable forever: node --test tests/
//
// tests/fixtures holds frozen copies of the codes Walker Pro 1.0 wrote and the ids it used (exported from the app
// repo by its scripts/export_site.py, never edited here). Every later version of the site must read those codes to
// exactly the same setups, open them for editing, and write them byte for byte the same way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encode, decode, usable, VERSION, LAUNCH_KEYS } from "../assets/js/setupcode.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalogue = read("../assets/data/catalogue.json");
const codes = read("./fixtures/setup-codes-1.0.json");
const ids = read("./fixtures/catalogue-1.0.json");
const { setupKeys } = catalogue;

test("every 1.0 code still means the same setup", () => {
  for (const { name, code, settings } of codes.accepted) {
    const decoded = decode(code, setupKeys);
    assert.ok(decoded, name);
    for (const [property, value] of Object.entries(settings)) assert.equal(decoded[property], value, `${name}: ${property}`);
  }
});

test("a code always means a whole setup, settings it doesn't carry at their absent value", () => {
  const beta5 = codes.accepted.find((c) => c.name === "beta5");
  const decoded = decode(beta5.code, setupKeys);
  assert.deepEqual(Object.keys(decoded).sort(), setupKeys.map((k) => k.property).sort());
  assert.equal(decoded.labels, setupKeys.find((k) => k.property === "labels").absent);
});

test("1.0 setups are written the same way", () => {
  // In the catalogue's own order, as the setup page writes it; settings added since 1.0 are left out
  for (const { name, code, canonical, settings } of codes.accepted) {
    if (canonical) assert.equal(encode(settings, setupKeys), code, name);
  }
});

test("what 1.0 turned down is still turned down", () => {
  for (const { name, code } of codes.rejected) assert.equal(decode(code, setupKeys), null, name);
});

test("the format constants never change", () => {
  assert.equal(VERSION, codes.version);
  assert.equal(LAUNCH_KEYS, codes.launchKeys);
});

test("every 1.0 setup key keeps its property and type", () => {
  for (const { key, property, type } of ids.setupKeys) {
    const now = setupKeys.find((k) => k.key === key);
    assert.deepEqual(now && { property: now.property, type: now.type }, { property, type }, `setup key ${key}`);
  }
});

test("every 1.0 id keeps its meaning", () => {
  const now = {
    fields: catalogue.fields, layouts: catalogue.layouts, progress: catalogue.progress, graphs: catalogue.graphs,
    show: catalogue.show,
  };
  for (const [table, entries] of Object.entries(now)) {
    const byId = new Map(entries.map((e) => [String(e.id), e.key]));
    for (const [id, key] of Object.entries(ids[table])) assert.equal(byId.get(id), key, `${table} id ${id}`);
  }
});

test("a code from a newer site opens here, its new settings skipped", () => {
  const newer = codes.accepted.find((c) => c.name === "newerComposer");
  const decoded = decode(newer.code, setupKeys);
  assert.deepEqual(decoded, decode(codes.accepted.find((c) => c.name === "default").code, setupKeys));
});

test("1.0 codes give light grey second lines, and a chosen shade survives a round trip", () => {
  // secondLineShade came after 1.0. Its absent value is light grey, the new default look for every screen: Walker's dark
  // grey was hard to read. Shades are catalogue.shades ids: 0 dark grey, 1 light grey, 2 white.
  const shade = setupKeys.find((k) => k.property === "secondLineShade");
  assert.equal(shade.absent, 1);
  assert.deepEqual(catalogue.shades.map((s) => [s.id, s.colour]), [[0, "#555555"], [1, "#aaaaaa"], [2, "#ffffff"]]);
  for (const { name, code } of codes.accepted) assert.equal(decode(code, setupKeys).secondLineShade, 1, name);
  const base = decode(codes.accepted[0].code, setupKeys);
  for (const id of [0, 1, 2]) assert.equal(decode(encode({ ...base, secondLineShade: id }, setupKeys), setupKeys).secondLineShade, id);
});

test("codes from before line icons show none, and a choice survives a round trip", () => {
  // lineIcons came with the watch's 1.3: bits catalogue.lineIcons.top and .bottom, off in every older code
  const icons = setupKeys.find((k) => k.property === "lineIcons");
  assert.equal(icons.absent, 0);
  assert.deepEqual(catalogue.lineIcons, { top: 1, bottom: 2 });
  for (const { name, code } of codes.accepted) assert.equal(decode(code, setupKeys).lineIcons, 0, name);
  const base = decode(codes.accepted[0].code, setupKeys);
  for (const bits of [0, 1, 2, 3]) assert.equal(decode(encode({ ...base, lineIcons: bits }, setupKeys), setupKeys).lineIcons, bits);
});

test("what was remembered from an earlier visit is kept, less anything a code can't carry", () => {
  for (const { name, code } of codes.accepted) {
    const settings = decode(code, setupKeys);
    const kept = usable(settings, setupKeys);
    assert.deepEqual(decode(encode({ ...settings, ...kept }, setupKeys), setupKeys), settings, name);
  }
  for (const wrong of [null, undefined, "text", [], {}]) assert.deepEqual(usable(wrong, setupKeys), {});
  for (const { property, type } of setupKeys) {
    for (const value of [NaN, Infinity, -1000, 2 ** 40, "7", null, {}]) assert.deepEqual(usable({ [property]: value }, setupKeys), {}, `${property} (${type}): ${value}`);
  }
});
