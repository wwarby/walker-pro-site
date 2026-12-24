// When things go wrong between the visitor and the site: downloads that fail, hang or crawl, and browsers too old for it
import { test, expect, ORIGIN, STANDARD } from "./site.mjs";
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

for (const path of ["/setup/", CODE]) {
  const name = path.replace(/#.*/, "");
  for (const file of ["catalogue.json", "devices.json"]) {
    test(`${name} works when ${file} only arrives on the third try`, async ({ page, seen }) => {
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

  test(`${name} says so when any one of its scripts is missing`, async ({ page, seen }) => {
    test.slow();
    const scripts = new Set();
    const note = (request) => request.url().startsWith(`${ORIGIN}/assets/js/`) && scripts.add(request.url());
    page.on("request", note);
    await page.goto(path);
    await works(page, path);
    page.off("request", note);
    expect(scripts.size).toBeGreaterThan(5);
    for (const script of scripts) {
      await page.route(script, (route) => route.abort());
      await page.goto("about:blank");
      await page.goto(path);
      await expect(failed(page), `without ${script}`).toBeVisible();
      await page.unroute(script);
    }
    forgive(seen);
  });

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
  await page.clock.runFor(19_000);
  await expect(failed(page)).toBeHidden();
  await page.clock.runFor(2_000);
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
