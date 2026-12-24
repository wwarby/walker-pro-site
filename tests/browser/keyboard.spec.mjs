// The setup page redraws itself after every choice: someone using a keyboard or a screen reader must still be on the
// button they pressed afterwards, not thrown back to the top of the page.
import { test, expect, catalogue } from "./site.mjs";

const layout = catalogue.layouts.find((l) => l.key === "COMPACT");
const ascent = catalogue.fields.find((f) => f.key === "ASCENT");

const focused = (page) => page.evaluate(() => {
  const el = document.activeElement;
  return el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}${el.dataset.layout ? `[data-layout="${el.dataset.layout}"]` : ""}${el.dataset.target ? `[data-target="${el.dataset.target}"]` : ""}${el.dataset.graph ? `[data-graph="${el.dataset.graph}"]` : ""}`;
});

// The panels stay hidden, and can't take the keyboard, until the page has drawn everything
async function open(setup, page) {
  await setup.open();
  await expect(page.locator(".composer.ready")).toBeAttached();
}

async function focus(button) {
  await button.focus();
  await expect(button).toBeFocused();
}

test("choosing a layout with the keyboard leaves the keyboard on it", async ({ setup, page }) => {
  await open(setup, page);
  const button = page.locator(`#layouts [data-layout="${layout.id}"]`);
  await focus(button);
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await focused(page)).toBe(`button[data-layout="${layout.id}"]`);
});

test("picking a field with the keyboard goes back to the place it was picked for", async ({ setup, page }) => {
  await open(setup, page);
  const place = page.locator('#slots [data-target="s1"], .map-button[data-target="s1"]').filter({ visible: true }).first();
  await focus(place);
  await page.keyboard.press("Enter");
  await expect(page.locator("#picker")).toBeVisible();
  const option = page.locator(`#picker .option[data-id="${ascent.id}"]`);
  await focus(option);
  await page.keyboard.press("Enter");
  await expect(page.locator("#picker")).toBeHidden();
  await expect(page.locator('#slots [data-target="s1"] .name')).toHaveText(ascent.name);
  await expect.poll(() => focused(page)).toBe('button[data-target="s1"]');
});

test("choosing a graph with the keyboard leaves the keyboard on it", async ({ setup, page }) => {
  await open(setup, page);
  await setup.chooseWatch("venu3");
  const button = page.locator("#graphs button:not([disabled])").nth(1);
  await focus(button);
  const chosen = await focused(page);
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await focused(page)).toBe(chosen);
});
