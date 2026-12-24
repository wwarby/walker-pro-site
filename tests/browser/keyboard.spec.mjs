// The setup page without a mouse or a finger
import { test, expect, field, STANDARD } from "./site.mjs";

// Safari only tabs to links and buttons when its settings say so, and phones have no Tab key
test.skip(({ browserName, isMobile }) => browserName === "webkit" || isMobile, "Tab is for keyboards");

const focused = (page) => page.evaluate(() => {
  const el = document.activeElement;
  if (el === document.body) return null;
  const s = getComputedStyle(el);
  const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" || el.closest(".lang, .drop") !== null || el.matches(".hit");
  return { id: el.id, target: el.dataset?.target, what: `${el.tagName} ${el.id} ${el.className?.baseVal ?? el.className}`, ring };
});

for (const path of ["/", "/setup/", "/help/", `/code/#c=${STANDARD}&w=fenix7`]) {
  test(`${path.replace(/#.*/, "")}: Tab reaches everything in turn, always showing where it is`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("load");
    if (/setup|code/.test(path)) await expect(page.locator("#code")).not.toBeEmpty();
    await page.keyboard.press("Tab");
    expect((await focused(page)).what).toContain("skip");
    const seen = [];
    for (let i = 0; i < 250; i++) {
      await page.keyboard.press("Tab");
      const now = await focused(page);
      if (!now || now.what.includes("skip")) break;
      expect(now.ring, `${now.what} shows it has the focus`).toBe(true);
      seen.push(now.what);
    }
    expect(seen.length).toBeGreaterThan(8);
    expect(seen.length, "Tab gets stuck").toBeLessThan(249);
  });
}

test("a field is picked and copied with the keyboard alone", async ({ setup, page, seen }) => {
  await setup.open();
  await page.locator('.map-button[data-target="s1"], .slot-button[data-target="s1"]').filter({ visible: true }).first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#picker")).toBeVisible();
  await expect(page.locator("#picker-search")).toBeFocused();
  await page.keyboard.type(field("ASCENT").name);
  const option = page.locator(`#picker .option[data-id="${field("ASCENT").id}"]`);
  for (let i = 0; i < 10 && !(await option.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(option).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#picker")).toBeHidden();
  // The page redraws once the picker has closed
  await expect(page.locator('#slots [data-target="s1"] .name')).toHaveText(field("ASCENT").name);
  expect((await setup.agrees()).places.s1).toBe("ASCENT");
  // Back where they were, not at the top of the page
  await expect.poll(async () => (await focused(page))?.target).toBe("s1");
  await page.keyboard.press("Enter");
  await expect(page.locator("#picker")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#picker")).toBeHidden();
  await expect.poll(async () => (await focused(page))?.target).toBe("s1");
  await page.locator("#copy").focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => seen.copied).toEqual([await setup.code()]);
});

test("the watch itself and the colours work from the keyboard", async ({ setup, page }) => {
  await setup.open();
  await setup.chooseWatch("venu3");
  await page.locator('#watch .hit[data-target="s3"]').focus();
  await page.keyboard.press("Space");
  await expect(page.locator("#picker")).toBeVisible();
  await page.locator("#tab-field").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#tab-colour")).toBeFocused();
  const before = await setup.code();
  await page.locator("#picker .swatch").nth(3).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#code")).not.toHaveText(before);
  await page.keyboard.press("Escape");
  await expect(page.locator("#picker")).toBeHidden();
  await expect.poll(async () => (await focused(page))?.target).toBe("s3");
});
