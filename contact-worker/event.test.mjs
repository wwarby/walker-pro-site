// Tests for the usage-event route, with D1 and the rate limiter faked: node --test event.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "./src/index.js";
import { parseEvent, readLimited, MAX_BODY } from "./src/event.js";
import { encode, decode, anonymousCode } from "../assets/js/setupcode.js";

const catalogue = JSON.parse(readFileSync(new URL("../assets/data/catalogue.json", import.meta.url)));
const ORIGIN = "https://walker-pro.wwarby.com";

// Walker's screen: every setting the code carries, at the catalogue's defaults
function settings(overrides = {}) {
  const all = Object.fromEntries(catalogue.setupKeys.map((k) => [k.property, 0]));
  return { ...all, ...catalogue.defaults, ...overrides };
}
const code = (overrides) => encode(settings(overrides), catalogue.setupKeys);
// The code a setup is counted as (anonymousCode): no waypoint, and settings added since counting began left out when off
const counted = (overrides) => anonymousCode(settings(overrides), catalogue.setupKeys);

function fakeEnv({ allow = true } = {}) {
  const rows = [];
  const limited = [];
  return {
    rows,
    limited,
    ALLOWED_ORIGINS: ORIGIN,
    EVENT_LIMITER: { limit: async ({ key }) => (limited.push(key), { success: allow }) },
    DB: {
      prepare: (sql) => ({
        bind: (...values) => ({ run: async () => rows.push({ sql, values }) }),
      }),
    },
  };
}

function post(body, { origin = ORIGIN, ip = "203.0.113.9" } = {}) {
  const request = new Request("https://walker-pro-api.wwarby.com/event", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { Origin: origin, "Content-Type": "text/plain;charset=UTF-8", "CF-Connecting-IP": ip },
  });
  Object.defineProperty(request, "cf", { value: { country: "GB" } });
  return request;
}

test("stores a copy of Walker's screen with the fields the layout shows", async () => {
  const env = fakeEnv();
  const res = await worker.fetch(post({ action: "copy", code: code(), device: "fenix7", lang: "de" }), env);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal(env.rows.length, 1);
  const [action, lang, country, device, layout, stored, fields, all] = env.rows[0].values;
  assert.deepEqual([action, lang, country, device, layout, stored], ["copy", "de", "GB", "fenix7", "CLASSIC", counted()]);
  assert.deepEqual(JSON.parse(fields), {
    top: "CLOCK", s1: "AVG_PACE", s2: "DISTANCE", s3: "PACE", s4: "HEART_RATE", s5: "TIMER",
    s6: "STEPS", t6: "STEPS_TODAY", s7: "CALORIES", t7: "CALORIES_TODAY", bottom: "BATTERY",
  });
  assert.equal(JSON.parse(all).s4, 37);
  assert.ok(!("waypointLat" in JSON.parse(all)));
  assert.deepEqual(env.limited, ["203.0.113.9"]);
});

test("records the layout as the watch draws it: too wide a layout gives way on a small screen", () => {
  assert.equal(parseEvent(JSON.stringify({ action: "copy", code: code({ layout: 3 }), device: "approachs50" })).layout, "DENSE");
  const small = parseEvent(JSON.stringify({ action: "copy", code: code({ layout: 3 }), device: "fr255s" }));
  assert.equal(small.layout, "CLASSIC");
  assert.ok(!("s8" in small.fields), "a slot the fallback layout doesn't show is left out");
  const big = parseEvent(JSON.stringify({ action: "copy", code: code({ layout: 4 }), device: "approachs7047mm" }));
  assert.equal(big.layout, "BIG_SCREEN");
  assert.equal(big.fields.s13, "GRADE");
});

test("an unknown watch keeps the chosen layout and stores no watch", () => {
  const event = parseEvent(JSON.stringify({ action: "send", code: code({ layout: 4 }), device: "not_a_watch" }));
  assert.equal(event.device, "");
  assert.equal(event.layout, "BIG_SCREEN");
  assert.equal(parseEvent(JSON.stringify({ action: "send", code: code(), device: "<b>" })).device, "");
});

test("leaves out empty places", () => {
  const event = parseEvent(JSON.stringify({ action: "copy", code: code({ s2: 0, bottom: 0 }) }));
  assert.ok(!("s2" in event.fields));
  assert.ok(!("bottom" in event.fields));
});

test("never stores a waypoint, in the settings or in the code", async () => {
  const home = { waypointLat: 53.38123, waypointLon: -1.47362 };
  const env = fakeEnv();
  await worker.fetch(post({ action: "copy", code: code(home), device: "fenix7" }), env);
  const [, , , , , stored, , all] = env.rows[0].values;
  assert.equal(stored, counted(), "the code is stored with the waypoint at 0, 0");
  assert.equal(stored, anonymousCode(settings(home), catalogue.setupKeys));
  assert.ok(!/53\.38|1\.47/.test(all));
  assert.ok(!("waypointLon" in JSON.parse(all)));
});

test("stores the same setup the same way however it arrived", () => {
  const link = parseEvent(JSON.stringify({ action: "open", code: `https://x/code/#c=${code()}&w=fenix7` }));
  const spaced = parseEvent(JSON.stringify({ action: "copy", code: ` "${code().slice(0, 20)}\n${code().slice(20)}" ` }));
  assert.equal(link.code, counted());
  assert.equal(spaced.code, counted());
});

test("a setup with no line icons is counted as the code it was before the setting existed", () => {
  const withoutKey = Object.fromEntries(Object.entries(settings()).filter(([p]) => p !== "lineIcons"));
  assert.equal(counted(), encode(withoutKey, catalogue.setupKeys));
  assert.equal(parseEvent(JSON.stringify({ action: "copy", code: code() })).code, counted());
  // Icons chosen are counted
  assert.equal(decode(counted({ lineIcons: 3 }), catalogue.setupKeys).lineIcons, 3);
  assert.notEqual(counted({ lineIcons: 2 }), counted());
});

test("reads a share link the way the watch does, and drops a bad language", () => {
  const event = parseEvent(JSON.stringify({ action: "open", code: `https://x/code/#c=${code()}&w=fenix7`, lang: "x-evil" }));
  assert.equal(event.layout, "CLASSIC");
  assert.equal(event.lang, "");
  assert.equal(parseEvent(JSON.stringify({ action: "open", code: code(), lang: "zh-Hans" })).lang, "zh-Hans");
  assert.equal(parseEvent(JSON.stringify({ action: "open", code: code(), lang: "pt" })).lang, "pt");
});

test("turns down anything that isn't a usage event", async () => {
  const good = code();
  const bad = [
    "not json",
    "null",
    "[]",
    { action: "delete", code: good },
    { action: "copy" },
    { action: "copy", code: 5 },
    { action: "copy", code: good.slice(0, -2) },
    { action: "copy", code: "x".repeat(301) },
    { action: "copy", code: good, device: 7 },
  ];
  for (const body of bad) {
    const env = fakeEnv();
    const res = await worker.fetch(post(body), env);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(env.rows.length, 0);
  }
});

test("turns down other sites, big bodies, other methods and too many events", async () => {
  const body = { action: "copy", code: code() };
  let env = fakeEnv();
  assert.equal((await worker.fetch(post(body, { origin: "https://evil.example" }), env)).status, 403);
  assert.equal((await worker.fetch(post("x".repeat(MAX_BODY + 1)), env)).status, 413);
  assert.equal((await worker.fetch(new Request("https://walker-pro-api.wwarby.com/event", { headers: { Origin: ORIGIN } }), env)).status, 405);
  assert.equal(env.rows.length, 0);
  env = fakeEnv({ allow: false });
  assert.equal((await worker.fetch(post(body), env)).status, 429);
  assert.equal(env.rows.length, 0);
});

test("stops reading a body without a length as soon as it passes the limit", async () => {
  let pulled = 0;
  let cancelled = false;
  const body = new ReadableStream({
    pull(controller) {
      pulled++;
      controller.enqueue(new Uint8Array(1024));
      if (pulled > 100) controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });
  const request = new Request("https://walker-pro-api.wwarby.com/event", { method: "POST", body, duplex: "half" });
  assert.equal(await readLimited(request, MAX_BODY), null);
  assert.ok(cancelled);
  assert.ok(pulled < 10, `read ${pulled} chunks`);
  // Bytes, not characters: 700 three-byte characters is 2,100 bytes
  assert.equal(await readLimited(new Request("https://x/", { method: "POST", body: "€".repeat(700) }), MAX_BODY), null);
  assert.equal(await readLimited(new Request("https://x/", { method: "POST", body: "€".repeat(600) }), MAX_BODY), "€".repeat(600));
});

test("answers the preflight for the page's origin only", async () => {
  const preflight = (origin) =>
    worker.fetch(new Request("https://walker-pro-api.wwarby.com/event", { method: "OPTIONS", headers: { Origin: origin } }), fakeEnv());
  assert.equal((await preflight(ORIGIN)).headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.equal((await preflight("https://evil.example")).headers.get("Access-Control-Allow-Origin"), null);
});

test("a database failure is a 500, not a crash", async () => {
  const env = fakeEnv();
  env.DB.prepare = () => ({ bind: () => ({ run: async () => { throw new Error("D1 down"); } }) });
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal((await worker.fetch(post({ action: "copy", code: code() }), env)).status, 500);
  } finally {
    console.error = original;
  }
});
