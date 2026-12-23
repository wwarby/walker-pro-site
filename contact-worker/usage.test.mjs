// Tests for the page side of usage events (assets/js/usage.js), with the browser faked: node --test usage.test.mjs
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const beacons = [];
function fakeBrowser(hostname = "walker-pro.wwarby.com", lang = "de") {
  globalThis.location = { hostname };
  globalThis.document = { documentElement: { dataset: { lang } } };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { sendBeacon: (url, blob) => (beacons.push({ url, blob }), true) },
  });
}
const tracked = [];
const stored = new Map();
beforeEach(() => {
  beacons.length = 0;
  tracked.length = 0;
  stored.clear();
  fakeBrowser();
  globalThis.localStorage = {
    getItem: (k) => (stored.has(k) ? stored.get(k) : null),
    setItem: (k, v) => stored.set(k, String(v)),
    removeItem: (k) => stored.delete(k),
  };
  globalThis.usage = { track: (name, props) => tracked.push({ name, props }) };
});

// A fresh copy of the module each time, so the once-per-code memory starts empty
const load = async () => (await import(`../assets/js/usage.js?${Math.random()}`)).logUse;

test("sends the action, code, watch and language as plain text to the Worker", async () => {
  const logUse = await load();
  logUse("copy", "AQID", "fenix7");
  assert.equal(beacons.length, 1);
  assert.equal(beacons[0].url, "https://walker-pro-api.wwarby.com/event");
  assert.equal(beacons[0].blob.type, "text/plain");
  assert.deepEqual(JSON.parse(await beacons[0].blob.text()), { action: "copy", code: "AQID", device: "fenix7", lang: "de" });
});

test("sends each action once per code", async () => {
  const logUse = await load();
  logUse("copy", "AQID", "fenix7");
  logUse("copy", "AQID", "fenix7");
  logUse("link", "AQID", "fenix7");
  logUse("copy", "AQIE", "fenix7");
  assert.deepEqual(beacons.length, 3);
});

test("sends nothing from a local preview, without a code or without sendBeacon", async () => {
  fakeBrowser("localhost");
  (await load())("copy", "AQID", "fenix7");
  fakeBrowser();
  (await load())("copy", "", "fenix7");
  globalThis.navigator.sendBeacon = undefined;
  (await load())("copy", "AQID", "fenix7");
  assert.equal(beacons.length, 0);
});

test("never throws, even when the beacon does", async () => {
  globalThis.navigator.sendBeacon = () => {
    throw new Error("blocked");
  };
  const logUse = await load();
  assert.doesNotThrow(() => logUse("copy", "AQID", ""));
});

test("English pages, with no language set, send en", async () => {
  delete globalThis.document.documentElement.dataset.lang;
  (await load())("open", "AQID", "");
  assert.equal(JSON.parse(await beacons[0].blob.text()).lang, "en");
});

test("also counts each action once in the central analytics, with the action and watch only", async () => {
  const logUse = await load();
  logUse("copy", "AQID", "fenix7");
  logUse("copy", "AQID", "fenix7");
  logUse("open", "AQID", "");
  assert.deepEqual(tracked, [
    { name: "setup_code", props: { action: "copy", watch: "fenix7" } },
    { name: "setup_code", props: { action: "open", watch: "" } },
  ]);
});

test("counts in the central analytics even without sendBeacon, and works before its script has loaded", async () => {
  globalThis.navigator.sendBeacon = undefined;
  (await load())("copy", "AQID", "fenix7");
  assert.equal(tracked.length, 1);
  delete globalThis.usage;
  globalThis.navigator.sendBeacon = (url, blob) => (beacons.push({ url, blob }), true);
  (await load())("copy", "AQID", "fenix7");
  assert.equal(beacons.length, 1);
});

test("sends nothing anywhere once the visitor has opted out, and again once they opt back in", async () => {
  const mod = await import(`../assets/js/usage.js?${Math.random()}`);
  delete globalThis.usage;
  mod.setAnalyticsOptedOut(true);
  assert.equal(mod.analyticsOptedOut(), true);
  mod.logUse("copy", "AQID", "fenix7");
  assert.equal(beacons.length, 0);
  mod.setAnalyticsOptedOut(false);
  mod.logUse("copy", "AQID", "fenix7");
  assert.equal(beacons.length, 1);
});

test("opting out goes through the central script when it has loaded", async () => {
  const calls = [];
  globalThis.usage = { optOut: () => calls.push("out"), optIn: () => calls.push("in"), track() {} };
  const mod = await import(`../assets/js/usage.js?${Math.random()}`);
  mod.setAnalyticsOptedOut(true);
  mod.setAnalyticsOptedOut(false);
  assert.deepEqual(calls, ["out", "in"]);
});
