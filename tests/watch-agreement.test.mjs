// The site and the watch must agree about every code, in both directions. The watch's side is tests/watch.mjs, which
// shares no code with the site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { encode, decode, crc8 } from "../assets/js/setupcode.js";
import { chosenColour } from "../assets/js/colours.js";
import { effectiveLayout, slotChoice } from "../assets/js/watch.js";
import { watchApplies, watchShows, releases, live } from "./watch.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalogue = read("../assets/data/catalogue.json");
const devices = read("../assets/data/devices.json");
const { setupKeys } = catalogue;
const corpora = readdirSync(new URL("./fixtures/", import.meta.url)).filter((f) => f.startsWith("setup-code-corpus-")).map((f) => read(`./fixtures/${f}`));
const accepted = corpora.flatMap((c) => [...c.accepted, ...(c.older || []), ...(c.newer || [])]);
const rejected = corpora.flatMap((c) => c.rejected || []);
const everyScreen = [...new Map(devices.map((d) => [`${d.width}x${d.height} ${d.premium}`, d])).values()];

function random(seed) {
  let s = seed >>> 0;
  const next = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  return { next, below: (n) => Math.floor(next() * n), from: (list) => list[Math.floor(next() * list.length)] };
}

// Any setup the setup page can make
function randomSetup(r) {
  const settings = { ...decode(corpora[0].accepted[0].code, setupKeys) };
  const field = () => r.from(catalogue.fields).id;
  Object.assign(settings, {
    layout: r.from(catalogue.layouts).id, graph: r.from(catalogue.graphs).id, units: r.below(3), labels: r.below(4 ** 13), lineIcons: r.below(4),
    paceAveraging: r.from([0, 5, 10, 30, 60]), hrAveraging: r.from([0, 5, 10, 30, 60]), showHrZone: r.below(2) === 1,
  });
  for (const place of catalogue.colours.places) {
    settings[place] = place !== "top" && r.below(6) === 0 ? 0 : field();
    const kind = r.below(3);
    settings[`${place}Colour`] = kind === 1 ? 1 + r.below(64) : 0;
    settings[`${place}Rgb`] = kind === 2 ? 1 + r.below(4096) : 0;
  }
  for (const bar of catalogue.progressBars) Object.assign(settings, { [bar.property]: r.from(catalogue.progress).id, [bar.goal]: r.below(3) ? r.below(catalogue.goalMax * 10) / 10 : 0 });
  for (const t of catalogue.targets) {
    settings[t.property] = t.type === "coordinate" ? Math.round((r.next() * 2 - 1) * t.max * 1e5) / 1e5 : t.type === "tenths" ? r.below(t.max * 10) / 10 : r.below(t.max + 1);
  }
  for (const i of catalogue.intervals) settings[i.property] = 1 + r.below(i.max);
  return settings;
}

test("the watch's reader here is held to the frozen codes too", () => {
  for (const { name, code, settings } of accepted) {
    const got = watchApplies(code);
    assert.ok(got, name);
    for (const [property, value] of Object.entries(settings)) assert.equal(got[property], value, `${name}: ${property}`);
  }
  for (const { name, code } of rejected) assert.equal(watchApplies(code), null, name);
});

test("the site and the watch read every frozen code the same way", () => {
  for (const { name, code } of [...accepted, ...rejected]) assert.deepEqual(decode(code, live.catalogue.setupKeys), watchApplies(code), name);
});

test("the watch reads what the site writes: 3,000 setups the setup page could make", () => {
  const r = random(11);
  for (let n = 0; n < 3000; n++) {
    const settings = randomSetup(r);
    const code = encode(settings, setupKeys);
    assert.ok(code.length <= catalogue.longestCode, `${code.length} characters`);
    const got = watchApplies(code);
    assert.ok(got, `the watch turned down ${code}`);
    for (const { property } of live.catalogue.setupKeys) assert.equal(Number(got[property]), Number(settings[property]), `${property} in ${code}`);
  }
});

test("the site draws the screen the watch draws, on every size of screen", () => {
  const r = random(12);
  for (let n = 0; n < 400; n++) {
    const settings = randomSetup(r);
    const code = encode(settings, setupKeys);
    for (const device of everyScreen) {
      const shows = watchShows(code, device);
      assert.equal(effectiveLayout(catalogue, settings.layout, device.width).key, shows.layout);
      for (const [place, colour] of Object.entries(shows.colours)) assert.equal(chosenColour(settings, place), colour, `${place} in ${code}`);
      for (const [slot, choice] of Object.entries(shows.beside)) assert.equal(slotChoice(settings, Number(slot)), choice, `slot ${slot} in ${code}`);
    }
  }
});

test("a layout neither knows is drawn as the watch draws it, Classic", () => {
  for (const layout of [5, 6, 77, 2 ** 28 - 1]) {
    for (const device of everyScreen) {
      const code = encode({ ...randomSetup(random(13)), layout }, setupKeys);
      assert.equal(watchShows(code, device).layout, "CLASSIC");
      assert.equal(effectiveLayout(catalogue, layout, device.width).key, "CLASSIC", `layout ${layout}`);
    }
  }
});

test("the site and the watch turn down the same damage", () => {
  // Codes with bytes changed and the checksum put right, so only the rules about what a code holds can catch them
  const r = random(14);
  let refused = 0;
  for (let n = 0; n < 6000; n++) {
    const bytes = [...Buffer.from(r.from(accepted).code, "base64url")].slice(0, -1);
    const damage = r.below(4);
    if (damage === 0) bytes.length = 1 + r.below(bytes.length);
    else if (damage === 1) bytes.splice(1 + r.below(bytes.length - 1), 1 + r.below(4));
    else if (damage === 2) bytes.splice(1 + r.below(bytes.length - 1), 0, r.below(256), r.below(256));
    else for (let i = 0; i < 3; i++) bytes[1 + r.below(bytes.length - 1)] = r.below(256);
    bytes.push(crc8(bytes));
    const code = Buffer.from(bytes).toString("base64url");
    const site = decode(code, live.catalogue.setupKeys);
    assert.deepEqual(site, watchApplies(code), code);
    if (!site) refused++;
  }
  assert.ok(refused > 1000 && refused < 6000, `${refused} refused`);
});

test("every release's watch reads the codes the site writes now", () => {
  const r = random(15);
  for (const { version, catalogue: then } of releases) {
    for (let n = 0; n < 200; n++) {
      const settings = randomSetup(r);
      const got = watchApplies(encode(settings, setupKeys), then);
      assert.ok(got, `${version} turned down a code`);
      for (const { property } of then.setupKeys) assert.equal(Number(got[property]), Number(settings[property]), `${version}: ${property}`);
    }
  }
});

for (const { version, catalogue: then } of releases) {
  test(`every ${version} id and setup key keeps its meaning`, () => {
    for (const { key, property, type, absent } of then.setupKeys) {
      const now = setupKeys.find((k) => k.key === key);
      assert.deepEqual(now && [now.property, now.type, now.absent], [property, type, absent], `setup key ${key}`);
    }
    for (const table of ["fields", "layouts", "progress", "graphs", "show", "shades"]) {
      for (const { id, key } of then[table]) assert.equal(catalogue[table].find((x) => x.id === id)?.key, key, `${table} id ${id}`);
    }
    for (const { id, key, bands } of then.layouts) assert.deepEqual(catalogue.layouts.find((l) => l.id === id).bands, bands, `${key} keeps its places`);
  });
}

test("ids are used once, and setup keys fit a byte", () => {
  for (const table of ["fields", "layouts", "progress", "graphs", "show", "shades"]) {
    assert.equal(new Set(catalogue[table].map((x) => x.id)).size, catalogue[table].length, table);
    assert.equal(new Set(catalogue[table].map((x) => x.key)).size, catalogue[table].length, table);
  }
  assert.equal(new Set(setupKeys.map((k) => k.key)).size, setupKeys.length);
  assert.ok(setupKeys.every((k) => Number.isInteger(k.key) && k.key >= 0 && k.key < 256));
  // The site finds a layout by its place in the list as well as by its id
  catalogue.layouts.forEach((l, i) => assert.equal(l.id, i, l.key));
});
