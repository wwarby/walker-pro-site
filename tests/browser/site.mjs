// What every browser test shares: the built site served at its real address, everything outside it stood in for, and
// a check after each test that nothing went wrong unseen (a script error, a missing file).
import { test as base, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import jsQR from "jsqr";
import { watchShows } from "../watch.mjs";

export { expect };
export const ORIGIN = "https://walker-pro.wwarby.com";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const BUILT = join(ROOT, "_site");
const LIVE = !!process.env.LIVE;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain",
};

const read = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));
export const catalogue = read("assets/data/catalogue.json");
export const watches = read("assets/data/devices.json");
export const corpora = Object.fromEntries(["1.0", "1.1", "1.3"].map((v) => [v, read(`tests/fixtures/setup-code-corpus-${v}.json`)]));
// The code for Walker's own screen, frozen: a new visitor's first code
export const STANDARD = corpora["1.3"].accepted.find((c) => c.name === "default").code;
export const field = (key) => catalogue.fields.find((f) => f.key === key);
export const watchCalled = (id) => watches.find((w) => w.id === id);

// As GitHub Pages serves it: folders by their index.html, and 404.html for anything missing
function serve(route) {
  const path = decodeURIComponent(new URL(route.request().url()).pathname);
  let file = normalize(join(BUILT, path));
  if (!file.startsWith(BUILT)) return route.abort();
  if (path.endsWith("/")) file = join(file, "index.html");
  const found = existsSync(file) && extname(file);
  if (!found) file = join(BUILT, "404.html");
  return route.fulfill({ status: found ? 200 : 404, contentType: TYPES[extname(file)] || "application/octet-stream", body: readFileSync(file) });
}

export const test = base.extend({
  // Where Cloudflare says the visitor is: null when it can't be reached, "silent" when it never answers
  country: ["GB", { option: true }],
  // The visitor's clipboard: "works", "refuses" or "missing"
  clipboard: ["works", { option: true }],
  // What went out and what went wrong. Runs for every test, whether it asks for it or not, or its pages would come from
  // the live site. Tests that expect a problem take it off the list
  seen: [async ({ context, page, country, clipboard }, use) => {
    if (!LIVE && !existsSync(join(BUILT, "index.html"))) throw new Error("No built site in _site: run scripts/test.sh");
    const seen = { problems: [], beacons: [], copied: [], contact: [], dialogs: [], strangers: [] };
    await context.exposeFunction("__beacon", (url, body) => seen.beacons.push({ url, ...JSON.parse(body) }));
    await context.exposeFunction("__copied", (text) => seen.copied.push(text));
    await context.addInitScript((clipboard) => {
      navigator.sendBeacon = (url, body) => {
        // The page may close before it's read, as a real visitor's may
        body.text().then((text) => window.__beacon(String(url), text)).catch(() => {});
        return true;
      };
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
        works: { writeText: (text) => window.__copied(text) }, refuses: { writeText: () => Promise.reject(new Error("no")) },
      }[clipboard] });
    }, clipboard);
    // The pages stop waiting for the visitor's country after 1.5 seconds, which a busy test machine can take to answer
    if (country !== "silent") {
      await context.addInitScript(() => {
        const wait = window.setTimeout;
        window.setTimeout = (run, ms, ...rest) => wait(run, ms === 1500 && document.documentElement.classList.contains("lang-wait") ? 30_000 : ms, ...rest);
      });
    }
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === ORIGIN) return LIVE ? route.continue() : serve(route);
      if (["blob:", "data:"].includes(url.protocol)) return route.continue();
      if (url.host === "www.cloudflare.com" && country === "silent") return;
      if (url.host === "www.cloudflare.com") return country ? route.fulfill({ contentType: "text/plain", headers: { "access-control-allow-origin": "*" }, body: `ip=203.0.113.7\nloc=${country}\n` }) : route.abort();
      if (url.host === "i.wwarby.com") return route.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: "" });
      if (url.host === "challenges.cloudflare.com") return route.fulfill({ contentType: "text/javascript", body: TURNSTILE });
      if (url.href === "https://walker-pro-api.wwarby.com/contact") {
        seen.contact.push(route.request().postData() ?? "");
        return route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"ok":true}' });
      }
      seen.strangers.push(url.href);
      return route.abort();
    });
    page.on("pageerror", (error) => seen.problems.push(`script error: ${error.message}`));
    page.on("console", (message) => {
      // Said again, with less detail, by the response and failure checks below
      // 2152398850 is Firefox's NS_BINDING_ABORTED: a font still loading as the visitor moved to the next page
      if (message.type() === "error" && !/Failed to load resource|cloudflare\.com|due to access control checks|download failed .* status=2152398850 /.test(message.text())) seen.problems.push(`console: ${message.text()}`);
    });
    page.on("response", (response) => {
      if (response.url().startsWith(ORIGIN) && response.status() >= 400) seen.problems.push(`${response.status()} ${response.url()}`);
    });
    page.on("requestfailed", (request) => {
      // Moving to the next page cancels what the last one was still loading, in each browser's own words
      const why = request.failure()?.errorText ?? "";
      if (request.url().startsWith(ORIGIN) && !/ERR_ABORTED|NS_BINDING_ABORTED|cancell?ed/i.test(why)) seen.problems.push(`${why} ${request.url()}`);
    });
    page.on("dialog", (dialog) => {
      seen.dialogs.push({ message: dialog.message(), text: dialog.defaultValue() });
      dialog.dismiss();
    });
    await use(seen);
    expect(seen.problems, "nothing went wrong unseen").toEqual([]);
    expect(seen.strangers, "the page called nobody unexpected").toEqual([]);
  }, { auto: true }],
  setup: async ({ page, seen }, use) => use(new SetupPage(page, seen)),
});

// Cloudflare's spam check, always passing
const TURNSTILE = `window.turnstile = {
  render(el, o) { this.o = o; return "w"; }, execute() { setTimeout(() => this.o.callback("test-token"), 0); },
  reset() {}, remove() {}, getResponse() { return ""; }, isExpired() { return false; }, ready(f) { f(); } };
  const name = new URL(document.currentScript.src).searchParams.get("onload"); if (name && window[name]) window[name]();`;

// The setup page, driven the way a person does: by what's on the screen
export class SetupPage {
  constructor(page, seen) {
    this.page = page;
    this.seen = seen;
  }

  async open(path = "/setup/") {
    await this.page.goto(path);
    await expect(this.page.locator("#code")).not.toBeEmpty();
  }

  code() {
    return this.page.locator("#code").textContent();
  }

  // Taps a place: beside the watch on a wide screen, else in the list of fields
  async openPlace(place) {
    await this.page.locator(`.map-button[data-target="${place}"], .slot-button[data-target="${place}"]`).filter({ visible: true }).first().click();
    await expect(this.page.locator("#picker")).toBeVisible();
  }

  async pick(place, fieldKey) {
    await this.openPlace(place);
    await this.page.locator(`#picker .option[data-id="${fieldKey ? field(fieldKey).id : 0}"]`).click();
    // The page redraws once the picker has closed
    await expect(this.page.locator("#picker")).toBeHidden();
    await expect(this.page.locator(`#slots [data-target="${place}"] .name`)).toHaveText(fieldKey ? field(fieldKey).name : "Nothing");
  }

  // In any language
  async pickAnything() {
    const before = await this.code();
    await this.openPlace("s1");
    await this.page.locator(`#picker .option[data-id="${field("ASCENT").id}"]`).click();
    await expect(this.page.locator("#code")).not.toHaveText(before);
  }

  async chooseWatch(id) {
    await this.page.locator("#device").selectOption(id);
  }

  async chooseLayout(key) {
    const { id } = catalogue.layouts.find((l) => l.key === key);
    await this.page.locator(`#layouts [data-layout="${id}"]`).click();
  }

  // Options, targets and interval walking are folded away
  async unfold() {
    const folds = this.page.locator("details.fold");
    for (let i = 0; i < (await folds.count()); i++) {
      if ((await folds.nth(i).getAttribute("open")) === null) await folds.nth(i).locator("summary").click();
    }
  }

  async paste(code) {
    await this.page.locator("#import").fill(code);
    await this.page.locator("#load").click();
  }

  // The heart of these tests: the code on the page, read as the watch reads it, is the screen the page is showing, and
  // every way of taking the code away (the bar, the phone button, the QR code) hands over that same code. Returns the
  // screen the watch draws.
  async agrees() {
    const page = await this.page.evaluate(() => {
      const $ = (s) => document.querySelector(s);
      const svg = $("#qr svg");
      return {
        code: $("#code").textContent, bar: $("#quick-code").textContent, next: $("#quick-next").href, device: $("#device").value,
        places: Object.fromEntries([...document.querySelectorAll("#slots .slot-button")].map((b) => [b.dataset.target, b.querySelector(".name").textContent])),
        tappable: [...document.querySelectorAll("#watch .hit")].map((h) => h.dataset.target),
        layout: $("#layouts [aria-pressed=true]")?.dataset.layout,
        bars: ["progress", "progress2", "ring", "ring2"].map((b) => $(`#bar-${b}`).value),
        qr: { size: Number(svg.getAttribute("viewBox").split(" ")[2]), path: svg.querySelector("path").getAttribute("d") },
      };
    });
    const device = watchCalled(page.device);
    const shows = watchShows(page.code, device);
    expect(shows, `the watch takes ${page.code}`).not.toBeNull();
    expect(page.code.length).toBeLessThanOrEqual(catalogue.longestCode);
    const names = Object.fromEntries(Object.entries(shows.places).map(([place, key]) => [place, key ? field(key).name : "Nothing"]));
    expect(page.places).toEqual(names);
    expect(page.tappable.filter((t) => t !== "graph").sort()).toEqual(Object.keys(shows.places).sort());
    expect(page.tappable.includes("graph")).toBe(shows.graph > 0);
    expect(page.bars.map(Number)).toEqual(["progress", "progress2", "ring", "ring2"].map((b) => shows.bars[b].measure));
    expect(page.bar).toBe(page.code);
    const link = `${ORIGIN}/code/#c=${page.code}&w=${page.device}`;
    expect(page.next).toBe(link);
    expect(readQr(page.qr)).toBe(link);
    return shows;
  }
}

// Reads a QR code drawn on the page, as a phone's camera would
export function readQr({ size, path }) {
  const scale = 4;
  const side = size * scale;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  for (const [, x, y] of path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) pixels.fill(0, ((y * scale + dy) * side + x * scale + dx) * 4, ((y * scale + dy) * side + x * scale + dx) * 4 + 3);
  }
  return jsQR(pixels, side, side)?.data;
}
