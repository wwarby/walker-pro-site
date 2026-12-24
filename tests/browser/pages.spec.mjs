import { test, expect, corpora, STANDARD, watches, watchCalled, field, ORIGIN } from "./site.mjs";
import { watchShows } from "../watch.mjs";

const RANDOM = corpora["1.3"].accepted.find((c) => c.name.startsWith("random")).code;

// ---------- The code page, opened on the phone ----------

test("the link from the computer shows the code on the phone, ready to copy @live", async ({ page, seen }) => {
  await page.goto(`/code/#c=${RANDOM}&w=venu3`);
  await expect(page.locator("#code")).toHaveText(RANDOM);
  await expect(page.locator("#code-watch svg")).toBeVisible();
  await expect(page.locator("#code-missing")).toBeHidden();
  await page.locator("#copy").click();
  await expect(page.locator("#copied")).toContainText("Copied");
  expect(seen.copied).toEqual([RANDOM]);
});

test("from the setup page's button to the phone's copy, the code never changes", async ({ setup, page, seen }) => {
  await setup.open();
  await setup.chooseWatch("venu3");
  await setup.pick("s1", "ASCENT");
  const code = await setup.code();
  await page.goto(await page.locator("#quick-next").getAttribute("href"));
  await page.locator("#copy").click();
  await expect.poll(() => seen.copied).toEqual([code]);
  expect(watchShows(seen.copied[0], watchCalled("venu3")).places.s1).toBe("ASCENT");
});

// Every word and value of a drawn watch, with its colour
const drawn = (page, watch) => page.locator(`${watch} svg text`).evaluateAll((all) => all.map((t) => [t.textContent, t.getAttribute("fill")]));

test("the phone draws the screen in the colours chosen on the computer", async ({ setup, page }) => {
  await setup.open();
  await setup.openPlace("s3");
  await page.locator("#tab-colour").click();
  await page.locator('#colour-swatches [data-colour="#ff0000"]').click();
  await page.locator("#picker-close").click();
  await expect.poll(async () => watchShows(await setup.code(), watchCalled("fenix7")).colours.s3).toBe("#ff0000");
  const onComputer = await drawn(page, "#watch");
  await page.goto(await page.locator("#quick-next").getAttribute("href"));
  await expect(page.locator("#code-watch svg")).toBeVisible();
  const onPhone = await drawn(page, "#code-watch");
  expect(onPhone.map(([, colour]) => colour)).toContain("#ff0000");
  expect(onPhone).toEqual(onComputer);
});

for (const id of ["venu3", "fenix7"]) {
  test(`the setup and code pages draw the same screen for the same code: ${id}`, async ({ setup, page }) => {
    test.slow();
    const codes = ["only secondLineShade 0", "only secondLineShade 2", "only s3Colour 49", "only s3Colour 65600"].map((name) => corpora["1.1"].accepted.find((c) => c.name === name).code);
    for (const code of [...codes, ...corpora["1.3"].accepted.filter((c) => /^(random [1-6]|longest)$/.test(c.name)).map((c) => c.code)]) {
      await page.goto(`/setup/?code=${code}`);
      await expect(page.locator("#toast")).toContainText("Screen loaded from your link");
      await setup.chooseWatch(id);
      const onComputer = await drawn(page, "#watch");
      await page.goto(`/code/#c=${code}&w=${id}`);
      await expect(page.locator("#code")).toHaveText(code);
      expect(await drawn(page, "#code-watch"), code).toEqual(onComputer);
    }
  });
}

test("Change this screen goes back to the setup page with the same screen", async ({ setup, page }) => {
  await page.goto(`/code/#c=${RANDOM}&w=venu3`);
  await page.locator("#edit").click();
  await expect(page.locator("#device")).toHaveValue("venu3");
  await expect(page.locator("#toast")).toContainText("Screen loaded from your link");
  expect(watchShows(await setup.code(), watchCalled("fr965"))).toEqual(watchShows(RANDOM, watchCalled("fr965")));
});

test("every shape of link people have opens", async ({ page }) => {
  test.slow();
  for (const hash of [`c=${RANDOM}`, RANDOM, `c=${RANDOM}&w=a-watch-that-went`, `w=venu3&c=${RANDOM}`, encodeURIComponent(`c=${RANDOM}&w=venu3`), `${RANDOM}==`, encodeURIComponent(`${RANDOM}=`), `c=${corpora["1.0"].older[0].code}`, `c=${corpora["1.0"].newer[0].code}`]) {
    await page.goto("about:blank");
    await page.goto(`/code/#${hash}`);
    await expect(page.locator("#code-card"), hash).toBeVisible();
    await expect(page.locator("#code"), hash).toHaveText(/^[A-Za-z0-9_-]{60,}=*$/);
  }
});

test("a link without a whole code says so, and offers no code to copy", async ({ page }) => {
  for (const hash of ["", "#c=", `#c=${RANDOM.slice(0, -4)}`, "#nonsense", "#50%", "#c=%E0%A4%A"]) {
    await page.goto("about:blank");
    await page.goto(`/code/${hash}`);
    await expect(page.locator("#code-missing"), hash).toBeVisible();
    await expect(page.locator("#code-card"), hash).toBeHidden();
  }
});

test("scanning a second code while the page is open shows the second", async ({ page }) => {
  await page.goto(`/code/#c=${RANDOM}&w=venu3`);
  await expect(page.locator("#code")).toHaveText(RANDOM);
  await page.evaluate((hash) => { location.hash = hash; }, `c=${STANDARD}&w=fenix7`);
  await expect(page.locator("#code")).toHaveText(STANDARD);
});

test.describe("a clipboard that refuses", () => {
  test.use({ clipboard: "refuses" });

  test("when the phone refuses to copy, the code is selected and the page says what to do", async ({ page }) => {
    await page.goto(`/code/#c=${RANDOM}`);
    await page.locator("#copy").click();
    await expect(page.locator("#copied")).toContainText("tap Copy");
    expect(await page.evaluate(() => getSelection().toString().trim())).toBe(RANDOM);
  });
});

test("what the code page counts leaves out the waypoint", async ({ page, seen }) => {
  const { code, settings } = corpora["1.0"].accepted.find((c) => c.settings.waypointLat && c.settings.waypointLon);
  expect(settings.waypointLat).not.toBe(0);
  await page.goto(`/code/#c=${code}&w=fenix7`);
  await expect.poll(() => seen.beacons.map((b) => b.action)).toEqual(["open"]);
  expect(watchShows(seen.beacons[0].code, watchCalled("fenix7")).targets).toMatchObject({ waypointLat: 0, waypointLon: 0 });
});

// ---------- Help and home ----------

test("the help page has steps for every watch @live", async ({ page }) => {
  await page.goto("/help/");
  const select = page.locator("#help-device");
  await expect(select.locator("option[value]:not([value=''])")).toHaveCount(watches.length);
  const lost = await page.evaluate(() => {
    const select = document.querySelector("#help-device");
    const none = [];
    for (const { value } of [...select.options].filter((o) => o.value)) {
      select.value = value;
      select.dispatchEvent(new Event("change"));
      if (document.querySelectorAll("#menus details[data-family]:not([hidden])").length !== 1 || !document.querySelector("#pick-result").textContent) none.push(value);
    }
    return none;
  });
  expect(lost).toEqual([]);
});

test("the help page remembers the watch picked on the setup page", async ({ setup, page }) => {
  await setup.open();
  await setup.chooseWatch("venu3");
  await page.goto("/help/");
  await expect(page.locator("#help-device")).toHaveValue("venu3");
});

test("the home page draws its watches and leads to the setup page @live", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.locator("#hero-watch svg")).toBeVisible();
  await expect(page.locator("#layout-gallery svg")).toHaveCount(5);
  await expect(page.locator("#fact-watches")).toHaveText(String(watches.length));
  if (!isMobile) {
    await page.locator('.site-header a[href="/setup/"]').click();
    await expect(page.locator("#code")).toHaveText(STANDARD);
  }
});

test("the phone menu opens and leads to the setup page", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only");
  await page.goto("/help/");
  await page.locator(".menu-toggle").click();
  await page.locator('.nav a[href="/setup/"]').click();
  await expect(page.locator("#code")).toHaveText(STANDARD);
});

// ---------- Old addresses ----------

for (const old of ["/ar/setup/", `/tr/code/#c=${RANDOM}&w=venu3`]) {
  test(`an address in a language the site dropped still works: ${old.slice(0, 10)}`, async ({ page, seen }) => {
    await page.goto(old);
    await page.waitForURL(`${ORIGIN}${old.slice(3)}`);
    await expect(page.locator("#code")).toHaveText(old.includes("#") ? RANDOM : STANDARD);
    seen.problems.splice(0, seen.problems.length, ...seen.problems.filter((p) => !p.startsWith("404 ")));
  });
}

// ---------- Getting in touch ----------

test("the contact form sends the message", async ({ page, seen }) => {
  await page.goto("/help/");
  await page.locator("#contact-send").click();
  await expect(page.locator("#contact-error")).toBeVisible();
  await page.locator("#contact-name").fill("Test Walker");
  await page.locator("#contact-email").fill("test@example.com");
  await page.locator("#contact-message").fill("Setup question");
  await page.locator("#contact-send").click();
  await expect(page.locator("#contact-sent")).toBeVisible();
  expect(seen.contact).toHaveLength(1);
  for (const part of ["Test Walker", "test@example.com", "Setup question", "test-token"]) expect(seen.contact[0]).toContain(part);
});
