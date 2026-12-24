// When things go wrong between the visitor and the site: downloads that fail, hang or crawl, and browsers too old for it
import { test, expect, STANDARD } from "./site.mjs";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

const CODE = `/code/#c=${STANDARD}&w=fenix7`;
const failed = (page) => page.locator("#load-failed");
const works = async (page, path) => {
  if (path === CODE) await expect(page.locator("#code-watch svg")).toBeVisible();
  await expect(page.locator("#code")).toHaveText(STANDARD);
};
// What each test here breaks is expected: only these files, and what follows from them
const forgive = (seen) => (seen.problems = []);
// A page's script and every script it imports, and they import
function scriptsOf(script, found = new Set()) {
  if (found.has(script)) return found;
  found.add(script);
  const source = readFileSync(new URL(`../../assets/js/${script}`, import.meta.url), "utf8");
  if (!script.startsWith("vendor/")) for (const [, next] of source.matchAll(/^(?:import|export) [^"]*"\.\/([^"]+)"/gm)) scriptsOf(next, found);
  return found;
}

for (const path of ["/setup/", CODE]) {
  const name = path.replace(/#.*/, "");
  for (const file of ["catalogue.json", "devices.json"]) {
    test(`${name} works when ${file} fails twice before it arrives`, async ({ page, seen }) => {
      let asked = 0;
      await page.route(`**/${file}`, (route) => (++asked === 1 ? route.abort() : asked === 2 ? route.fulfill({ status: 503, body: "" }) : route.fallback()));
      await page.goto(path);
      await works(page, path);
      await expect(failed(page)).toBeHidden();
      expect(asked).toBe(3);
      forgive(seen);
    });

    test(`${name} says so when ${file} never arrives, and trying again works`, async ({ page, seen }) => {
      let down = true;
      await page.route(`**/${file}`, (route) => (down ? route.fulfill({ status: 500, body: "" }) : route.fallback()));
      await page.goto(path);
      await expect(failed(page)).toBeVisible();
      await expect(failed(page)).toBeInViewport();
      down = false;
      await failed(page).getByRole("button").click();
      await works(page, path);
      await expect(failed(page)).toBeHidden();
      forgive(seen);
    });
  }

  // A visit each: Safari would use the script it still had from the last one
  for (const script of scriptsOf(path === CODE ? "code.js" : "composer.js")) {
    test(`${name} says so when ${script} is missing`, async ({ page, seen }) => {
      await page.route(`**/assets/js/${script}`, (route) => route.abort());
      await page.goto(path);
      await expect(failed(page)).toBeVisible();
      forgive(seen);
    });
  }

  test(`${name} says so in a browser too old to read its scripts`, async ({ page, seen }) => {
    await page.route(/\/assets\/js\/(composer|code)\.js/, async (route) => route.fulfill({ contentType: "text/javascript", body: "let a = ;" }));
    await page.goto(`/de${path}`);
    await expect(failed(page)).toBeVisible();
    await expect(failed(page)).toContainText(parse(readFileSync(new URL("../../_data/i18n/de.yml", import.meta.url), "utf8"))["load.failed"].replace(/<[^>]+>/g, ""));
    forgive(seen);
  });

  test(`${name} waits out a slow connection`, async ({ page }) => {
    test.slow();
    await page.route("**/assets/**", async (route) => {
      await new Promise((r) => setTimeout(r, 1200));
      await route.fallback().catch(() => {});
    });
    await page.goto(path, { waitUntil: "commit" });
    await expect(page.locator("#code")).toHaveText(STANDARD, { timeout: 30_000 });
    await expect(failed(page)).toBeHidden();
  });
}

test("a download that hangs gets the message, which goes once the page works", async ({ page }) => {
  await page.clock.install();
  let arrive;
  const held = new Promise((r) => (arrive = r));
  await page.route("**/devices.json", async (route) => { await held; await route.fallback(); });
  await page.goto("/setup/");
  await expect(page.locator("#code")).toBeEmpty();
  await page.clock.runFor(10_000);
  await expect(failed(page)).toBeHidden();
  await page.clock.runFor(11_000);
  await expect(failed(page)).toBeVisible();
  arrive();
  await works(page, "/setup/");
  await expect(failed(page)).toBeHidden();
});

test("with no styles, fonts, pictures or visit counting, a screen can still be set up", async ({ setup, page, seen }) => {
  await page.route(/\.(css|woff2|webp|jpg|png|svg)(\?|$)|i\.wwarby\.com/, (route) => route.abort());
  await setup.open();
  await page.locator('.slot-button[data-target="s1"]').first().dispatchEvent("click");
  await page.locator("#picker .option").nth(5).dispatchEvent("click");
  await expect(page.locator("#code")).not.toHaveText(STANDARD);
  await setup.agrees();
  await page.locator("#copy").dispatchEvent("click");
  await expect.poll(() => seen.copied).toEqual([await setup.code()]);
  forgive(seen);
});

test.describe("with JavaScript turned off", () => {
  test.use({ javaScriptEnabled: false });
  test("the pages can be read, and the setup page says why it's empty", async ({ page }) => {
    await page.goto("/setup/");
    await expect(failed(page)).toBeVisible();
    for (const path of ["/", "/help/"]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
    }
    await expect(page.locator("#contact-send")).toBeDisabled();
  });
});
