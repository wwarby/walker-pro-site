// The built site in the browsers of spring 2023 (Chrome 113, Safari 16.4, Firefox 112), for people who don't update:
// a screen is set up, coloured, copied and opened on the phone, and every page opens. A script of its own, because the
// other browser tests need a Playwright too new to drive browsers this old.
//   node smoke.mjs [chromium] [webkit] [firefox]
import playwright from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { watchShows } from "../watch.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ORIGIN = "https://walker-pro.wwarby.com";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".avif": "image/avif", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".ico": "image/x-icon" };
const read = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));
const catalogue = read("assets/data/catalogue.json");
const watch = read("assets/data/devices.json").find((w) => w.id === "venu3");
const id = (key) => catalogue.fields.find((f) => f.key === key).id;

function serve(route) {
  const url = new URL(route.request().url());
  if (url.origin !== ORIGIN) return route.abort();
  const file = join(ROOT, "_site", url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname);
  if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
  return route.fulfill({ contentType: TYPES[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
}

const wanted = process.argv.slice(2);
for (const kind of wanted.length ? wanted : ["chromium", "webkit", "firefox"]) {
  const browser = await playwright[kind].launch();
  for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1366, height: 768 }]) {
    const context = await browser.newContext({ baseURL: ORIGIN, viewport, locale: "en-GB" });
    context.setDefaultTimeout(20_000);
    const problems = [];
    await context.route("**/*", serve);
    await context.addInitScript(() => {
      localStorage.setItem("lang", "en");
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { window.copied = text; } } });
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => problems.push(error.message));
    const where = `${kind} ${browser.version()} at ${viewport.width}x${viewport.height}`;
    const fits = async (path) => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${where}: ${path} scrolls sideways`);
      assert.ok(await page.evaluate(() => !document.querySelector("#load-failed") || document.querySelector("#load-failed").offsetHeight === 0), `${where}: ${path} says it didn't load`);
    };
    const place = (target) => page.locator(`.map-button[data-target="${target}"]:visible, .slot-button[data-target="${target}"]:visible`).first();
    const code = () => page.locator("#code").textContent();
    const changed = (from) => page.waitForFunction((from) => document.querySelector("#code").textContent !== from, from);

    await page.goto("/setup/");
    await page.waitForFunction(() => document.querySelector("#code").textContent);
    await page.locator("#device").selectOption("venu3");
    let before = await code();
    await place("s1").click();
    await page.locator("#picker-search").fill("ascent");
    const list = await page.locator("#picker-groups").boundingBox();
    assert.ok(list.height > 100, `${where}: the list of fields is ${list.height}px high`);
    await page.locator(`#picker .option[data-id="${id("ASCENT")}"]`).click();
    await changed(before);
    before = await code();
    await place("s3").click();
    await page.locator("#tab-colour").click();
    await page.locator("#picker .swatch").nth(3).click();
    await changed(before);
    await page.locator("#picker-close").click();
    const made = await code();
    assert.equal(watchShows(made, watch).places.s1, "ASCENT", where);
    await page.locator("#copy").click();
    await page.waitForFunction((made) => window.copied === made, made);
    await fits("/setup/");

    await page.goto(`/code/#c=${made}&w=venu3`);
    await page.locator("#code-watch svg").waitFor();
    assert.equal(await code(), made, where);
    await page.locator("#copy").click();
    await page.waitForFunction((made) => window.copied === made, made);
    await fits("/code/");
    await page.goto("/help/");
    await page.locator("#contact-send:enabled").waitFor();
    await page.locator("#help-device").selectOption("venu3");
    await fits("/help/");
    await page.goto("/");
    await page.locator("#layout-gallery svg").first().waitFor({ state: "attached" });
    await fits("/");
    assert.deepEqual(problems, [], where);
    console.log(`ok  ${where}`);
    await context.close();
  }
  await browser.close();
}
