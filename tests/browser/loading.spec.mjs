// How pages arrive: nothing moves once it's on the screen, nothing is fetched twice, and nobody waits to be told what their
// browser already says about their language.
import { expect, test, ORIGIN } from "./site.mjs";

const PAGES = ["/", "/setup/", "/help/", "/de/setup/", "/th/"];

for (const path of PAGES) {
  test(`${path} stays still while it loads`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "only Chrome measures layout shifts");
    await page.addInitScript((lang) => {
      localStorage.setItem("lang", lang);
      window.moved = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.moved.push({ by: e.value, what: e.sources.map((s) => s.node?.id || s.node?.className || s.node?.nodeName) });
      }).observe({ type: "layout-shift", buffered: true });
    }, path.match(/^\/(de|th)\//)?.[1] ?? "en");
    // The stylesheet first, then the scripts and the font late, as on a slow connection: whatever they change shows as movement
    await page.route(/\.(js|mjs|json|woff2)$/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.fallback();
    });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    if (path.endsWith("setup/")) await expect(page.locator("#slots .slot-button").first()).toBeAttached();
    await page.waitForTimeout(500);
    const moved = await page.evaluate(() => window.moved);
    // Google calls 0.1 good
    expect(moved.reduce((sum, m) => sum + m.by, 0), JSON.stringify(moved)).toBeLessThan(0.02);
  });
}

for (const path of ["/", "/setup/", "/help/", "/code/"]) {
  test(`${path} fetches each file once`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("lang", "en"));
    const fetched = [];
    page.on("request", (request) => { if (request.url().startsWith(ORIGIN) && /\.(js|mjs|json)$/.test(request.url())) fetched.push(new URL(request.url()).pathname); });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(fetched.length).toBeGreaterThan(3);
    expect(fetched.sort()).toEqual([...new Set(fetched)].sort());
  });
}

test("a hiccup fetching the page's data is put right by asking again", async ({ setup, page, seen }) => {
  await page.addInitScript(() => localStorage.setItem("lang", "en"));
  const failed = new Set();
  await page.route(/assets\/data\/.*\.json$/, (route) => {
    const url = route.request().url();
    if (failed.has(url)) return route.fallback();
    failed.add(url);
    return route.abort();
  });
  await setup.open();
  await setup.agrees();
  expect(failed.size).toBe(2);
  seen.problems.length = 0;
});

test("the setup page keeps its panels out of sight until they work", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("lang", "en"));
  let answer;
  const held = new Promise((resolve) => { answer = resolve; });
  await page.route(/catalogue\.json$/, async (route) => { await held; await route.fallback(); });
  await page.goto("/setup/", { waitUntil: "commit" });
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator("#quick-copy")).toBeHidden();
  answer();
  await expect(page.locator("#copy")).toBeVisible();
  await expect(page.locator("#watch svg")).toBeVisible();
});

for (const reducedMotion of ["no-preference", "reduce"]) {
  test(`a script that never arrives doesn't leave the setup page empty (motion: ${reducedMotion})`, async ({ page, seen }) => {
    await page.addInitScript(() => localStorage.setItem("lang", "en"));
    await page.route(/composer\.js$/, (route) => route.abort());
    await page.emulateMedia({ reducedMotion });
    await page.goto("/setup/");
    await expect(page.locator("#copy")).toBeVisible({ timeout: 10_000 });
    seen.problems.length = 0;
  });
}

test.describe("when the browser's language and time zone agree", () => {
  const lookups = (page) => {
    const asked = [];
    page.on("request", (request) => { if (request.url().includes("cloudflare.com/cdn-cgi")) asked.push(request.url()); });
    return asked;
  };

  test.describe("in London", () => {
    test.use({ timezoneId: "Europe/London", locale: "en-GB", country: "silent" });
    test("the English page shows at once, without asking where they are", async ({ page }) => {
      const asked = lookups(page);
      await page.goto("/help/");
      await expect(page.locator("html")).not.toHaveClass(/lang-wait/);
      await expect(page.locator("h1")).toBeVisible();
      expect(asked).toEqual([]);
    });
  });

  test.describe("in Berlin", () => {
    test.use({ timezoneId: "Europe/Berlin", locale: "de-DE", country: "silent" });
    test("the German page opens without asking, with everything after the address", async ({ page }) => {
      const asked = lookups(page);
      await page.goto("/help/?from=test#contact");
      await page.waitForURL("**/de/help/?from=test#contact");
      await expect(page.locator("h1")).toBeVisible();
      expect(asked).toEqual([]);
    });
  });

  test.describe("a German browser in London", () => {
    test.use({ timezoneId: "Europe/London", locale: "de-DE", country: "GB" });
    test("the two disagree, so the country still decides", async ({ page }) => {
      const asked = lookups(page);
      await page.goto("/help/");
      await expect.poll(() => page.evaluate(() => localStorage.getItem("lang-auto"))).toBe("en");
      expect(asked).toHaveLength(1);
      expect(new URL(page.url()).pathname).toBe("/help/");
    });
  });
});

test("the home page's field tabs show one group at a time", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("lang", "en"));
  await page.goto("/");
  await expect(page.locator("#hero-watch svg")).toBeVisible();
  const tabs = page.locator(".field-tab");
  await tabs.nth(3).click();
  await expect(tabs.nth(3)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".field-tab-panel:not([hidden])")).toHaveCount(1);
  const picture = page.locator(".field-tab-panel:not([hidden]) img").first();
  await expect.poll(() => picture.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(4)).toBeFocused();
  await expect(tabs.nth(4)).toHaveAttribute("aria-selected", "true");
});
