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
beforeEach(() => {
  beacons.length = 0;
  fakeBrowser();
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
