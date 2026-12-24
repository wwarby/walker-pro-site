// Makes assets/img/social.jpg, the picture shown when someone shares a link to the site: the hero photo with the watch and
// the name. No words beyond the name, so it serves every language. Run after scripts/build.sh, when the hero changes:
//   node scripts/social-image.mjs
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const { chromium } = createRequire(join(root, "tests/package.json"))("@playwright/test");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, locale: "en-GB" });
await page.addInitScript(() => localStorage.setItem("lang", "en"));
await page.route("**/*", (route) => {
  const url = new URL(route.request().url());
  const file = join(root, "_site", url.pathname.replace(/\/$/, "/index.html"));
  if (url.host !== "walker-pro.wwarby.com" || !existsSync(file)) return route.abort();
  return route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] });
});
await page.goto("https://walker-pro.wwarby.com/");
await page.locator("#hero-watch svg").waitFor();
await page.evaluate(() => {
  const watch = document.querySelector(".hero-visual .watch-case");
  const card = document.createElement("div");
  card.className = "social hero-visual";
  card.innerHTML = `<img class="photo" src="/assets/img/hero-ridge-1200.jpg" alt=""><div class="shade"></div><div class="name"><img src="/assets/img/icon.svg" alt=""><span>Walker <b>Pro</b></span></div>`;
  card.append(watch);
  document.body.replaceChildren(card);
  const style = document.createElement("style");
  style.textContent = `
    .social { position: fixed; inset: 0; width: 1200px; height: 630px; border-radius: 0; aspect-ratio: auto; }
    .social::after { content: none; }
    .social .photo { position: absolute; inset: 0; width: 1200px; height: 1500px; transform: translateY(-330px); }
    .social .shade { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(5, 6, 8, 0.35), transparent 45%), linear-gradient(180deg, transparent 50%, rgba(5, 6, 8, 0.75)); }
    .social .watch-case { width: 470px; left: 56px; bottom: 80px; }
    .social .name { position: absolute; right: 64px; bottom: 60px; display: flex; align-items: center; gap: 22px; font: 800 72px/1 var(--font); letter-spacing: -0.035em; color: #fff; }
    .social .name b { color: var(--accent-2); font-weight: 800; }
    .social .name img { width: 92px; height: 92px; }`;
  document.head.append(style);
});
await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
await page.screenshot({ path: join(root, "assets/img/social.jpg"), type: "jpeg", quality: 86 });
await browser.close();
