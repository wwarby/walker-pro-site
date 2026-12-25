import { test, expect, catalogue, corpora, STANDARD, field, watchCalled } from "./site.mjs";
import { watchShows } from "../watch.mjs";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

const read = (path) => parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
// English and German stand for every language, and Japanese for one that shares nothing with them
const languages = read("_data/languages.yml").filter((l) => ["en", "de", "ja"].includes(l.code));
const RANDOM = corpora["1.3"].accepted.find((c) => c.name.startsWith("random")).code;

// Text left in the wrong state: a {placeholder} nobody filled, or the script's own words for nothing
const leftovers = (page) => page.evaluate(() => (document.body.innerText.match(/\{\w+\}|undefined|\[object Object\]|NaN/g) || []));
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const { code: lang, slug, hreflang, dir } of languages) {
  const base = slug ? `/${slug}` : "";
  const text = read(`_data/i18n/${lang}.yml`);

  test(`${lang}: setting up a watch, start to finish ${lang === "de" || lang === "ja" ? "@live" : ""}`, async ({ setup, page, seen }) => {
    await setup.open(`${base}/setup/`);
    await expect(page.locator("html")).toHaveAttribute("lang", hreflang);
    await expect(page.locator("html")).toHaveAttribute("dir", dir);
    // The same screen gives the same code whatever the language
    expect(await setup.code()).toBe(STANDARD);
    await setup.openPlace("s1");
    await expect(page.locator("#picker-title")).toHaveText(text["place.s1"]);
    const option = page.locator(`#picker .option[data-id="${field("ASCENT").id}"]`);
    await expect(option).toContainText(text["field.ASCENT"]);
    await option.click();
    await expect(page.locator('#slots [data-target="s1"] .name')).toHaveText(text["field.ASCENT"]);
    const code = await setup.code();
    expect(watchShows(code, watchCalled("fenix7")).places.s1).toBe("ASCENT");
    await setup.unfold();
    expect(await leftovers(page)).toEqual([]);
    expect(await sideways(page), "the page scrolls sideways").toBeLessThanOrEqual(0);
    // To the phone, in the same language
    const next = await page.locator("#quick-next").getAttribute("href");
    expect(next).toBe(`https://walker-pro.wwarby.com${base}/code/#c=${code}&w=fenix7`);
    await page.goto(next);
    await expect(page.locator("#code")).toHaveText(code);
    await page.locator("#copy").click();
    await expect(page.locator("#copied")).toHaveText(text["code.copied"]);
    expect(seen.copied).toEqual([code]);
    expect(await leftovers(page)).toEqual([]);
    expect(await sideways(page), "the code page scrolls sideways").toBeLessThanOrEqual(0);
  });

  if (lang !== "ja") test(`${lang}: the home and help pages open`, async ({ page }) => {
    for (const path of ["/", "/help/"]) {
      await page.goto(base + path);
      await expect(page.locator("h1")).toBeVisible();
      if (path === "/help/") {
        await page.locator("#help-device").selectOption("venu3");
        await expect(page.locator("#pick-result")).not.toBeEmpty();
      } else await expect(page.locator("#layout-gallery svg")).toHaveCount(catalogue.layouts.length);
      expect(await leftovers(page)).toEqual([]);
      expect(await sideways(page), `${path} scrolls sideways`).toBeLessThanOrEqual(0);
    }
  });
}

// ---------- Finding a visitor's language must never lose their code ----------

test.describe("a visitor from Germany", () => {
  test.use({ country: "DE" });

  test("lands on the German page, with the code from the link", async ({ page }) => {
    await page.goto(`/code/#c=${RANDOM}&w=venu3`);
    await page.waitForURL("**/de/code/#*");
    await expect(page.locator("#code")).toHaveText(RANDOM);
  });

  test("lands on the German setup page with the screen from the link", async ({ setup, page }) => {
    await page.goto(`/setup/?code=${RANDOM}`);
    await page.waitForURL("**/de/setup/**");
    await expect(page.locator("#code")).not.toBeEmpty();
    expect(watchShows(await setup.code(), watchCalled("fr965"))).toEqual(watchShows(RANDOM, watchCalled("fr965")));
  });

  test("keeps the language they pick, and their screen with it", async ({ setup, page, isMobile }) => {
    await page.goto("/setup/");
    await page.waitForURL("**/de/setup/");
    await expect(page.locator("#code")).not.toBeEmpty();
    await setup.pickAnything();
    const code = await setup.code();
    if (isMobile) await page.locator(".menu-toggle").click();
    await page.locator("[data-lang-menu]").filter({ visible: true }).first().selectOption({ label: "English" });
    await page.waitForURL("https://walker-pro.wwarby.com/setup/");
    await expect(page.locator("#code")).toHaveText(code);
    await page.reload();
    await expect(page.locator("#code")).toHaveText(code);
    expect(page.url()).toBe("https://walker-pro.wwarby.com/setup/");
  });
});

test.describe("when nobody answers where the visitor is", () => {
  test.use({ country: "silent" });

  test("the page stops waiting and shows itself", async ({ setup, page }) => {
    await setup.open();
    await expect(page.locator("html")).not.toHaveClass(/lang-wait/);
    await expect(page.locator("#code")).toBeVisible();
  });
});

test.describe("when nobody can say where the visitor is", () => {
  test.use({ country: null, locale: "fr-FR" });

  test("their browser's language decides, and the code comes along", async ({ page }) => {
    await page.goto(`/code/#c=${RANDOM}&w=venu3`);
    await page.waitForURL("**/fr/code/#*");
    await expect(page.locator("#code")).toHaveText(RANDOM);
  });
});
