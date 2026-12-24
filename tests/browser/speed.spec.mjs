// How fast the pages are on a slow phone, and a limit on how heavy each may get, so a slow change can't go live. The built
// site comes from a server on this computer, compressed as GitHub Pages compresses it, down a 4G connection to a
// processor four times slower than this one (what Lighthouse calls mobile).
import { test, expect, chromium } from "@playwright/test";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { STANDARD } from "./site.mjs";

const SITE = fileURLToPath(new URL("../../_site/", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".ico": "image/x-icon" };
const SQUEEZED = /html|javascript|json|css|svg/;

// Weights in KB as downloaded, before anyone scrolls: each about a fifth over what the page weighed in December 2026. A page over
// its limit is worth a look first, and a higher limit only if what it gained is worth the wait.
// Times in milliseconds: Google calls a first paint under 1800, a largest paint under 2500 and blocking under 200 good and over 600 poor. The
// setup page blocks for 130 to 315 on GitHub, depending on the machine it gets, so only poor fails
const LIMITS = {
  "/": { ready: "#hero-watch svg", weight: 280, scripts: 30 },
  "/setup/": { ready: "#quick-code:not(:empty)", weight: 190, scripts: 64 },
  "/de/setup/": { ready: "#quick-code:not(:empty)", weight: 205, scripts: 64 },
  [`/code/#c=${STANDARD}&w=fenix7`]: { ready: "#code-watch svg", weight: 155, scripts: 47 },
  "/help/": { ready: "#contact-send:enabled", weight: 120, scripts: 16 },
};
const TIMES = { paint: 1800, largest: 2500, ready: 3000, blocked: 600 };
// Times mean nothing on a computer busy with other things, so only GitHub's count: SPEED=1 to check them here
const TIMED = !!(process.env.CI || process.env.SPEED);

let server, browser, origin;
test.describe.configure({ mode: "serial" });
test.beforeAll(async () => {
  server = createServer((request, response) => {
    let path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = join(SITE, path);
    if (!file.startsWith(SITE) || !existsSync(file)) return response.writeHead(404).end();
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    const squeezed = SQUEEZED.test(type);
    response.writeHead(200, { "content-type": type, "cache-control": "max-age=600", ...(squeezed && { "content-encoding": "gzip" }) });
    response.end(squeezed ? gzipSync(readFileSync(file)) : readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://localhost:${server.address().port}`;
  browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
});
test.afterAll(async () => {
  await browser?.close();
  server?.close();
});

async function visit(path, ready) {
  const context = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true, locale: "en-GB", timezoneId: "Europe/London" });
  await context.addInitScript((lang) => {
    localStorage.setItem("lang", lang);
    window.speed = { largest: 0, blocked: 0 };
    new PerformanceObserver((list) => { for (const e of list.getEntries()) window.speed.largest = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => { for (const e of list.getEntries()) window.speed.blocked += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true });
  }, path.startsWith("/de/") ? "de" : "en");
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setBlockedURLs", { urls: ["*://i.wwarby.com/*", "*://challenges.cloudflare.com/*"] });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const kinds = new Map();
  const weights = { all: 0, scripts: 0 };
  cdp.on("Network.responseReceived", ({ requestId, type }) => kinds.set(requestId, type));
  cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
    weights.all += encodedDataLength / 1024;
    if (kinds.get(requestId) === "Script") weights.scripts += encodedDataLength / 1024;
  });
  await page.goto(origin + path, { waitUntil: "commit" });
  await page.locator(ready).first().waitFor({ state: "attached", timeout: 30_000 });
  const usable = await page.evaluate(() => performance.now());
  await page.waitForLoadState("networkidle");
  const speed = await page.evaluate(() => ({ ...window.speed, paint: performance.getEntriesByName("first-contentful-paint")[0]?.startTime }));
  await context.close();
  return { weight: weights.all, scripts: weights.scripts, ready: usable, ...speed };
}

for (const [path, limits] of Object.entries(LIMITS)) {
  const name = path.replace(/#.*/, "");
  test(`${name} stays light, and quick on a slow phone`, async () => {
    test.setTimeout(120_000);
    const visits = [];
    for (let i = 0; i < 3; i++) visits.push(await visit(path, limits.ready));
    // The best of three: a computer can only be slowed down by what else it's doing
    const best = Object.fromEntries(Object.keys(visits[0]).map((what) => [what, Math.round(Math.min(...visits.map((v) => v[what])))]));
    console.log(`${name.padEnd(11)} ${Object.entries(best).map(([what, n]) => `${what} ${n}`).join("  ")}`);
    expect.soft(best.weight, "KB downloaded").toBeLessThan(limits.weight);
    expect.soft(best.scripts, "KB of scripts").toBeLessThan(limits.scripts);
    if (TIMED) for (const [what, limit] of Object.entries(TIMES)) expect.soft(best[what], `${what}, ms`).toBeLessThan(limit);
  });
}
