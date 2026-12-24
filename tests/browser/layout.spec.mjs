// The site on every size of screen: nothing cut off, off the edge, too small to tap or out of reach, in every language
import { test, expect, STANDARD } from "./site.mjs";
import { looksBroken, outOfReach } from "./fits.mjs";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

const text = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const languages = parse(text("_data/languages.yml")).filter((l) => l.enabled);
const PAGES = ["/", "/setup/", "/help/", `/code/#c=${STANDARD}&w=fenix7`];
const home = (code) => { const { slug } = languages.find((l) => l.code === code); return slug ? `/${slug}` : ""; };
const nameOf = (path) => path.replace(/#.*/, "");

// Real screens, phone to television: the ones people have, and each width where the design changes, both sides of it
const SCREENS = [320, 344, 360, 375, 384, 390, 393, 402, 412, 420, 430, 440, 480, 540, 600, 673, 712, 744, 768, 800, 820, 834, 853, 912, 1024, 1080, 1112, 1133,
  1180, 1194, 1280, 1366, 1440, 1536, 1680, 1728, 1920, 2048, 2560, 3440, 3840];
const TURNS = [...text("assets/css/site.css").matchAll(/@media[^{]*/g)].flatMap(([rule]) => [...rule.matchAll(/(?:min|max)-width: *(\d+)px/g)].map((m) => Number(m[1])));
const WIDTHS = [...new Set([...SCREENS, ...TURNS.flatMap((w) => [w - 1, w, w + 1])])].sort((a, b) => a - b);

async function open(page, path) {
  // A page already open at this address with another code would only change its hash
  await page.goto("about:blank");
  await page.goto(path);
  if (path.includes("/setup/")) await expect(page.locator("#code")).not.toBeEmpty();
  else if (path.includes("/code/")) await expect(page.locator("#code-watch svg")).toBeVisible();
  else if (path.includes("/help/")) await expect(page.locator("#contact-send")).toBeEnabled();
  else await expect(page.locator("#layout-gallery svg").first()).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
}
// The page has redrawn itself for a new size (composer.js waits for the resizing to stop)
const settle = (page) => page.evaluate(() => new Promise((r) => setTimeout(() => requestAnimationFrame(r), location.pathname.includes("/setup/") ? 180 : 20)));
const still = (page) => page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished)));

for (const { code: lang } of languages) {
  for (const path of PAGES) {
    test(`${lang} ${nameOf(path)} fits every width of screen @screens`, async ({ page }) => {
      test.setTimeout(120_000);
      await open(page, home(lang) + path);
      if (path === "/setup/" || path === "/help/") await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
      const broken = [];
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await settle(page);
        broken.push(...(await looksBroken(page)).map((problem) => `${width}px: ${problem}`));
      }
      expect(broken).toEqual([]);
    });
  }
}

// The list of fields has the longest names in the smallest space. The lowest heights are a phone on its side with its keyboard up
const SIDEWAYS = [[568, 320], [568, 200], [640, 360], [640, 190], [667, 375], [667, 200], [740, 360], [852, 393], [852, 190], [932, 430], [932, 220], [956, 440]];
for (const { code: lang } of languages) {
  test(`${lang}: the list of fields fits every screen, and a phone on its side @screens`, async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, `${home(lang)}/setup/`);
    await page.locator('.map-button[data-target="s3"], .slot-button[data-target="s3"]').filter({ visible: true }).first().click();
    const broken = [];
    for (const [width, height] of [...WIDTHS.map((w) => [w, 900]), ...SIDEWAYS]) {
      await page.setViewportSize({ width, height });
      await settle(page);
      await still(page);
      broken.push(...(await looksBroken(page)).map((problem) => `${width}x${height}: ${problem}`));
    }
    await expect(page.locator("#picker")).toBeVisible();
    expect(broken).toEqual([]);
  });
}

// Whole screens, height too: phones both ways up, folding phones, tablets, laptops, split windows, big monitors
const DEVICES = {
  "iPhone SE (1st)": [320, 568], "iPhone SE": [375, 667], "Galaxy S": [360, 780], "iPhone 15": [393, 852], "iPhone 17 Pro Max": [440, 956],
  "Galaxy Fold, closed": [344, 882], "Galaxy Fold, open": [768, 884], "iPhone SE (1st) on its side": [568, 320], "small Android on its side": [640, 360],
  "iPhone SE on its side": [667, 375], "iPhone 15 on its side": [852, 393], "iPhone 17 Pro Max on its side": [956, 440], "iPad mini": [744, 1133],
  "iPad": [820, 1180], "iPad on its side": [1180, 820], "iPad Pro 13": [1032, 1376], "old laptop": [1024, 600], "small laptop": [1280, 620], "laptop": [1366, 650],
  "phone with its keyboard up": [390, 420], "half a monitor": [960, 1040], "full HD": [1920, 970], "4K": [3840, 2000],
};
for (const [device, [width, height]] of Object.entries(DEVICES)) {
  test(`${device}: everything can be seen and tapped @screens`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    for (const lang of ["en", "de", "el", "he"]) {
      for (const path of PAGES) {
        await open(page, home(lang) + path);
        const where = `${lang} ${nameOf(path)}`;
        expect.soft(await looksBroken(page), where).toEqual([]);
        expect.soft(await outOfReach(page), where).toEqual([]);
        await usable(page, where, path === "/setup/");
      }
    }
  });
}

// The menu and the field picker, open
async function usable(page, where, setup) {
  await page.evaluate(() => scrollTo(0, 0));
  const menu = page.locator(".menu-toggle");
  if (await menu.isVisible()) {
    await menu.click();
    expect.soft(await looksBroken(page), `${where}, menu open`).toEqual([]);
    expect.soft(await outOfReach(page, ".site-header"), `${where}, menu open`).toEqual([]);
    await menu.click();
  }
  if (!setup) return;
  await page.locator('.map-button[data-target="s3"], .slot-button[data-target="s3"]').filter({ visible: true }).first().click();
  const picker = page.locator("#picker");
  await expect(picker).toBeVisible();
  await still(page);
  expect.soft(await looksBroken(page), `${where}, picker open`).toEqual([]);
  expect.soft(await outOfReach(page, "#picker header"), `${where}, picker open`).toEqual([]);
  const room = await page.evaluate(() => ({ list: document.querySelector("#picker-groups").clientHeight, screen: innerHeight }));
  expect.soft(room.list, `${where}: room for the list of fields`).toBeGreaterThanOrEqual(Math.min(120, room.screen * 0.3));
  await page.locator("#tab-colour").click();
  await still(page);
  expect.soft(await looksBroken(page), `${where}, colours open`).toEqual([]);
  expect.soft(await outOfReach(page, "#picker"), `${where}, colours open`).toEqual([]);
  await page.locator("#picker-close").click();
}

// In each browser's own way of laying a page out, both ways up
for (const lang of ["en", "de", "he"]) {
  test(`${lang}: every page fits this device, both ways up`, async ({ page }) => {
    test.setTimeout(120_000);
    const { width, height } = page.viewportSize();
    for (const size of [{ width, height }, { width: height, height: width }]) {
      await page.setViewportSize(size);
      for (const path of PAGES) {
        await open(page, home(lang) + path);
        const where = `${nameOf(path)} at ${size.width}x${size.height}`;
        expect.soft(await looksBroken(page), where).toEqual([]);
        expect.soft(await outOfReach(page), where).toEqual([]);
        await usable(page, where, path === "/setup/");
      }
    }
  });
}

test("turning the phone keeps the screen being made, and the picker open beside the watch", async ({ setup, page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await setup.open();
  await setup.pick("s1", "ASCENT");
  const code = await setup.code();
  await setup.openPlace("s3");
  for (const [width, height] of [[852, 393], [393, 852], [1180, 820], [852, 393]]) {
    await page.setViewportSize({ width, height });
    await settle(page);
    await still(page);
    await expect(page.locator("#picker")).toBeVisible();
    const box = await page.locator("#picker").boundingBox();
    expect(box.x + box.width, `${width}x${height}`).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height, `${width}x${height}`).toBeLessThanOrEqual(height + 1);
    expect(await setup.code()).toBe(code);
  }
  // On its side, the watch stays in view beside the picker
  const [watch, picker] = [await page.locator("#watch").boundingBox(), await page.locator("#picker").boundingBox()];
  expect(watch.x + watch.width).toBeLessThanOrEqual(picker.x + 1);
  await page.locator(`#picker .option[data-id="0"]`).click();
  await expect(page.locator("#code")).not.toHaveText(code);
});

// A phone's keyboard covers the bottom of the page without changing its size, which only the visual viewport knows
for (const [way, size, left] of [["upright", { width: 393, height: 852 }, 500], ["on its side", { width: 852, height: 393 }, 190]]) {
  test(`${way}, the list of fields stays above the phone's keyboard`, async ({ setup, page }) => {
    await page.setViewportSize(size);
    await setup.open();
    await setup.openPlace("s3");
    // The phone may also have pushed the page up to show the box being typed in
    for (const pushed of [0, Math.round((size.height - left) * 0.9)]) {
      await page.evaluate(([height, offsetTop]) => {
        Object.defineProperties(visualViewport, { height: { configurable: true, get: () => height }, offsetTop: { configurable: true, get: () => offsetTop } });
        visualViewport.dispatchEvent(new Event("resize"));
      }, [left, pushed]);
      await still(page);
      const [picker, list] = [await page.locator("#picker").boundingBox(), await page.locator("#picker-groups").boundingBox()];
      expect(picker.y).toBeGreaterThanOrEqual(pushed - 1);
      expect(list.y + list.height).toBeLessThanOrEqual(pushed + left + 1);
      expect(list.height).toBeGreaterThan(100);
      const close = await page.locator("#picker-close").boundingBox();
      expect(close.y).toBeGreaterThanOrEqual(pushed);
      expect(close.y + close.height).toBeLessThanOrEqual(list.y);
    }
    await page.locator("#picker-search").fill("zzzz");
    await page.locator("#picker-close").click();
    await expect(page.locator("#picker")).toBeHidden();
  });
}

// Text made bigger in the browser's settings (twice the size at most), and pages zoomed to 400%, which leaves a
// laptop 320 x 256 pixels: what WCAG asks for
for (const size of [20, 24, 32]) {
  test(`text at ${(size / 16) * 100}% still fits @screens`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript((size) => {
      new MutationObserver((_, watcher) => {
        if (!document.documentElement) return;
        document.documentElement.style.fontSize = `${size}px`;
        watcher.disconnect();
      }).observe(document, { childList: true });
    }, size);
    for (const lang of ["en", "de", "el", "he"]) {
      for (const path of PAGES) {
        for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 720]]) {
          await page.setViewportSize({ width, height });
          await open(page, home(lang) + path);
          expect.soft(await looksBroken(page), `${lang} ${nameOf(path)} at ${width}x${height}`).toEqual([]);
        }
      }
    }
  });
}
test("zoomed in to 400%, everything can still be reached @screens", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 256 });
  for (const path of PAGES) {
    await open(page, path);
    expect.soft(await looksBroken(page), nameOf(path)).toEqual([]);
    expect.soft(await outOfReach(page), nameOf(path)).toEqual([]);
  }
});
