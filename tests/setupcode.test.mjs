// Setup codes stay readable forever: node --test tests/
//
// tests/fixtures holds frozen copies of the codes Walker Pro 1.0 wrote and the ids it used (exported from the app
// repo by its scripts/export_site.py, never edited here). Every later version of the site must read those codes to
// exactly the same setups, open them for editing, and write them byte for byte the same way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encode, decode, VERSION, LAUNCH_KEYS } from "../assets/js/setupcode.js";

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
  for (const { name, code, canonical, settings } of codes.accepted) {
    if (!canonical) continue;
    // Only 1.0's settings, in 1.0's order: settings added since are written after them
    const oneZeroKeys = ids.setupKeys.map(({ key }) => setupKeys.find((k) => k.key === key));
    assert.equal(encode(settings, oneZeroKeys), code, name);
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
