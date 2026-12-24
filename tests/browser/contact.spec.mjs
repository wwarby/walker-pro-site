// The contact form: everything that can stop a message is said, and what was written is never lost
import { test, expect } from "./site.mjs";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

const text = parse(readFileSync(new URL("../../_data/i18n/en.yml", import.meta.url), "utf8"));
const error = (page, key) => expect(page.locator("#contact-error")).toHaveText(text[`help.form.err.${key}`]);
const send = (page) => page.locator("#contact-send").click();
const API = "https://walker-pro-api.wwarby.com/contact";
const answer = (page, body, status = 200) => page.route(API, (route) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body }));

async function write(page, { name = "Test Walker", email = "test@example.com", message = "Setup question" } = {}) {
  await page.locator("#contact-name").fill(name);
  await page.locator("#contact-email").fill(email);
  await page.locator("#contact-message").fill(message);
}
const kept = (page) => expect(page.locator("#contact-message")).toHaveValue("Setup question");
const file = (name, size = 100) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.alloc(size, 1) });

test.beforeEach(async ({ page }) => {
  await page.goto("/help/");
  await expect(page.locator("#contact-send")).toBeEnabled();
});

test("each missing answer is asked for, and its box gets the cursor", async ({ page, seen }) => {
  for (const missing of ["name", "email", "message"]) {
    await write(page, { [missing]: "  " });
    await send(page);
    await error(page, "required");
    await expect(page.locator(`#contact-${missing}`)).toBeFocused();
    await expect(page.locator(`#contact-${missing}`)).toHaveAttribute("aria-invalid");
    await page.locator(`#contact-${missing}`).pressSequentially("x");
    await expect(page.locator(`#contact-${missing}`)).not.toHaveAttribute("aria-invalid");
  }
  for (const email of ["nobody", "a@", "@b.com", "a b@c.com"]) {
    await write(page, { email });
    await send(page);
    await error(page, "email");
  }
  expect(seen.contact).toEqual([]);
  await write(page);
  await send(page);
  await expect(page.locator("#contact-sent")).toBeVisible();
  await expect(page.locator("#contact-error")).toBeHidden();
});

for (const [says, body, key] of [
  ["it was too big", '{"ok":false,"error":"too_big"}', "big"], ["there were too many", '{"ok":false,"error":"rate"}', "rate"],
  ["the spam check failed", '{"ok":false,"error":"captcha"}', "captcha"], ["something was missing", '{"ok":false,"error":"invalid"}', "required"],
  ["something nobody planned for", '{"ok":false,"error":"new"}', "failed"], ["nothing it can read", "<html>502</html>", "failed"],
]) {
  test(`when the server says ${says}, the message stays and can be sent again`, async ({ page, seen }) => {
    await write(page);
    await answer(page, body);
    await send(page);
    await error(page, key);
    await kept(page);
    await page.unroute(API);
    await send(page);
    await expect(page.locator("#contact-sent")).toBeVisible();
    expect(seen.contact).toHaveLength(1);
  });
}

test("offline, the message stays and can be sent again", async ({ page, seen }) => {
  await write(page);
  await page.route(API, (route) => route.abort());
  await send(page);
  await error(page, "offline");
  await kept(page);
  await page.unroute(API);
  await send(page);
  await expect(page.locator("#contact-sent")).toBeVisible();
  // Firefox puts its own message about the lost request in the console
  seen.problems = [];
});

test("a blocked spam check says so, and works once it's let through", async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
  await page.reload();
  await expect(page.locator("#contact-send")).toBeEnabled();
  await write(page);
  await send(page);
  await error(page, "captcha");
  await kept(page);
  await page.unroute("https://challenges.cloudflare.com/**");
  await send(page);
  await expect(page.locator("#contact-sent")).toBeVisible();
});

test("pressing Send twice sends one message", async ({ page }) => {
  let sent = 0;
  await page.route(API, async (route) => {
    sent++;
    await new Promise((r) => setTimeout(r, 400));
    await route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"ok":true}' });
  });
  await write(page);
  await page.locator("#contact-send").dblclick();
  await expect(page.locator("#contact-sent")).toBeVisible();
  expect(sent).toBe(1);
});

test("files are listed, limited and removed, and go with the message", async ({ page, seen }) => {
  const input = page.locator("#contact-files");
  const listed = page.locator("#contact-file-list .name");
  await input.setInputFiles([file("one.png"), file("two.fit"), file("three.pdf")]);
  await expect(listed).toHaveText(["one.png", "two.fit", "three.pdf"]);
  await input.setInputFiles(file("one.png"));
  await expect(listed).toHaveCount(3);
  await input.setInputFiles(file("program.exe"));
  await error(page, "type");
  await input.setInputFiles([file("4.jpg"), file("5.jpg"), file("6.jpg")]);
  await error(page, "big");
  await input.setInputFiles(file("film.mp4", 10 * 1024 * 1024));
  await error(page, "big");
  await expect(listed).toHaveCount(3);
  await page.locator("#contact-file-list .remove").nth(1).click();
  await expect(listed).toHaveText(["one.png", "three.pdf"]);
  await write(page);
  await send(page);
  await expect(page.locator("#contact-sent")).toBeVisible();
  // WebKit doesn't show Playwright the files in what it sends
  if (seen.contact[0]) for (const name of ["one.png", "three.pdf"]) expect(seen.contact[0]).toContain(name);
  expect(seen.contact[0]).not.toContain("two.fit");
  await page.locator("#contact-again").click();
  await expect(page.locator("#contact-message")).toBeFocused();
  await expect(page.locator("#contact-message")).toHaveValue("");
  await expect(page.locator("#contact-file-list")).toBeHidden();
});

test("without the list of watches, the form still sends", async ({ page, seen }) => {
  await page.route("**/devices.json", (route) => route.abort());
  await page.reload();
  await expect(page.locator("#contact-send")).toBeEnabled();
  await write(page);
  await send(page);
  await expect(page.locator("#contact-sent")).toBeVisible();
  expect(page.url()).not.toContain("Setup");
  seen.problems = [];
});

test("while the list of watches hangs, the form still sends", async ({ page, seen }) => {
  await page.route("**/devices.json", () => {});
  await page.reload();
  await write(page);
  await send(page);
  await expect(page.locator("#contact-sent")).toBeVisible();
  expect(seen.contact).toHaveLength(1);
});

test("before the page's script has run, Send can't put the message in the address", async ({ page, seen }) => {
  await page.route("**/contact.js", (route) => route.abort());
  await page.reload();
  await expect(page.locator("#contact-send")).toBeDisabled();
  await expect(page.locator("#load-failed")).toBeVisible();
  await write(page);
  await page.locator("#contact-email").press("Enter");
  await page.waitForTimeout(300);
  expect(page.url()).not.toContain("example.com");
  seen.problems = [];
});
