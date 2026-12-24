import AxeBuilder from "@axe-core/playwright";
import { test, expect, catalogue, watches, corpora, STANDARD, field, watchCalled } from "./site.mjs";
import { watchShows, watchApplies, live } from "../watch.mjs";

test("a new visitor gets Walker's own screen and its code @live", async ({ setup, page }) => {
  await setup.open();
  expect(await setup.code()).toBe(STANDARD);
  const shows = await setup.agrees();
  expect(shows.places).toMatchObject({ top: "CLOCK", s4: "HEART_RATE", bottom: "BATTERY" });
  await expect(page.locator("#watch svg")).toBeVisible();
});

test("picking fields changes the code to the screen shown @live", async ({ setup }) => {
  await setup.open();
  await setup.pick("s1", "ASCENT");
  await setup.pick("top", "HEART_RATE");
  await setup.pick("t6", null);
  await setup.pick("bottom", "CLOCK");
  const shows = await setup.agrees();
  expect(shows.places).toMatchObject({ s1: "ASCENT", top: "HEART_RATE", t6: null, bottom: "CLOCK" });
});

test("tapping the watch itself chooses a place", async ({ setup, page }) => {
  await setup.open();
  await page.locator('#watch .hit[data-target="s4"]').click();
  await expect(page.locator("#picker-title")).toHaveText("Middle, centre");
  await page.locator(`#picker .option[data-id="${field("ELEVATION").id}"]`).click();
  await setup.agrees();
});

test("the picker finds fields by name and steps through the places", async ({ setup, page }) => {
  await setup.open();
  await setup.openPlace("top");
  await expect(page.locator("#picker-count")).toHaveText("Position 1 of 11");
  await page.locator("#picker-next").click();
  await expect(page.locator("#picker-title")).toHaveText("Top row, left");
  await page.locator("#picker-prev").click();
  await page.locator("#picker-prev").click();
  await expect(page.locator("#picker-title")).toHaveText("Bottom line");
  await page.locator("#picker-search").fill("sunrise");
  await expect(page.locator("#picker .option").first()).toContainText(/sunrise/i);
  await page.locator("#picker-search").fill("zzzz");
  await expect(page.locator("#picker .option")).toHaveCount(0);
  await expect(page.locator("#picker-groups")).toContainText("No fields match");
  await page.locator("#picker-close").click();
  expect(await setup.code()).toBe(STANDARD);
});

test("every way of taking the code away gives the same code @live", async ({ setup, page, seen, isMobile }) => {
  await setup.open();
  await setup.pick("s2", "ASCENT");
  const code = await setup.code();
  await page.locator("#copy").click();
  await expect.poll(() => seen.copied).toEqual([code]);
  await expect(page.locator("#toast")).toHaveText("Code copied");
  await page.locator("#copy-link").click();
  const link = `https://walker-pro.wwarby.com/code/#c=${code}&w=fenix7`;
  await expect.poll(() => seen.copied).toEqual([code, link]);
  if (isMobile) await expect(page.locator("#quick-next")).toHaveAttribute("href", link);
  else {
    await page.locator("#quick-copy").click();
    await expect.poll(() => seen.copied).toEqual([code, link, code]);
  }
  await setup.agrees();
});

test("the phone's share sheet gets the link to the code", async ({ setup, page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { configurable: true, value: async (what) => { window.shared = what; } }));
  await setup.open();
  await setup.pick("s2", "ASCENT");
  await page.locator("#share").click();
  expect((await page.evaluate(() => window.shared)).url).toBe(`https://walker-pro.wwarby.com/code/#c=${await setup.code()}&w=fenix7`);
});

test.describe("a clipboard that refuses", () => {
  test.use({ clipboard: "refuses" });

  test("when the browser refuses to copy, the code is offered to copy by hand", async ({ setup, page, seen }) => {
    await setup.open();
    await page.locator("#copy").click();
    await expect.poll(() => seen.dialogs).toEqual([{ message: "Copy this:", text: STANDARD }]);
  });
});

test.describe("no clipboard", () => {
  test.use({ clipboard: "missing" });

  test("a browser with no clipboard at all still gives the code", async ({ setup, page, seen }) => {
    await setup.open();
    await page.locator("#copy").click();
    await expect.poll(() => seen.dialogs.map((d) => d.text)).toEqual([STANDARD]);
  });
});

test("the screen is still there after a reload, and Reset brings Walker's back", async ({ setup, page }) => {
  await setup.open();
  await setup.chooseWatch("fr965");
  await setup.chooseLayout("DENSE");
  await setup.pick("s10", "ASCENT");
  const code = await setup.code();
  await setup.open();
  expect(await setup.code()).toBe(code);
  await expect(page.locator("#device")).toHaveValue("fr965");
  await setup.agrees();
  await page.locator("#reset").click();
  expect(await setup.code()).toBe(STANDARD);
  await setup.agrees();
});

test("a code pasted in opens for editing, and a bad one changes nothing", async ({ setup, page }) => {
  await setup.open();
  const { code } = corpora["1.0"].accepted.find((c) => c.name.startsWith("random"));
  await setup.paste(`  “${code}”\n`);
  await expect(page.locator("#import-result")).toContainText("Loaded");
  const mine = await setup.code();
  expect(watchShows(mine, watchCalled("fr965"))).toEqual(watchShows(code, watchCalled("fr965")));
  await setup.agrees();
  for (const bad of ["", "hello", code.slice(0, -3), code + code, "https://walker-pro.wwarby.com/setup/"]) {
    await setup.paste(bad);
    await expect(page.locator("#import-result")).toContainText("isn't a Walker Pro setup code");
    expect(await setup.code()).toBe(mine);
  }
});

test("a share link pasted in opens too", async ({ setup, page }) => {
  await setup.open();
  const { code } = corpora["1.3"].accepted.find((c) => c.name.startsWith("random"));
  await setup.paste(`https://walker-pro.wwarby.com/code/#c=${code}&w=venu3`);
  await expect(page.locator("#import-result")).toContainText("Loaded");
  expect(watchShows(await setup.code(), watchCalled("fr965"))).toEqual(watchShows(code, watchCalled("fr965")));
});

test("a setup link opens its screen, once: later edits survive a reload", async ({ setup, page }) => {
  const { code } = corpora["1.1"].accepted.find((c) => c.name.startsWith("random"));
  await setup.open(`/setup/?code=${code}`);
  expect(page.url()).toBe("https://walker-pro.wwarby.com/setup/");
  expect(watchShows(await setup.code(), watchCalled("fr965"))).toEqual(watchShows(code, watchCalled("fr965")));
  await setup.pick("s3", "ASCENT");
  const edited = await setup.code();
  await page.reload();
  await expect(page.locator("#code")).toHaveText(edited);
});

test("a setup link with a broken code opens the last screen instead", async ({ setup }) => {
  await setup.open("/setup/?code=broken");
  expect(await setup.code()).toBe(STANDARD);
  await setup.agrees();
});

test("a code with choices this site doesn't know yet opens as the watch shows it", async ({ setup }) => {
  // From a newer site: a layout, fields, bar and graph that don't exist here
  await setup.open();
  const code = await setup.page.evaluate(async () => {
    const { encode, decode } = await import("/assets/js/setupcode.js");
    const { setupKeys } = await (await fetch("/assets/data/catalogue.json")).json();
    const settings = decode(document.querySelector("#code").textContent, setupKeys);
    return encode({ ...settings, layout: 9, s1: 250, progress: 99, graph: 9 }, setupKeys);
  });
  await setup.open(`/setup/?code=${code}`);
  const shows = await setup.agrees();
  expect(shows).toMatchObject({ layout: "CLASSIC", graph: 0, places: { s1: null, s2: "DISTANCE" } });
  await setup.pick("s1", "ASCENT");
  await setup.chooseLayout("COMPACT");
  expect((await setup.agrees()).layout).toBe("COMPACT");
});

for (const [what, block] of [
  ["blocks site storage", () => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("denied", "SecurityError"); } })],
  ["has no storage left", () => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; }],
]) {
  test(`setting up works in a browser that ${what}`, async ({ setup, page }) => {
    await page.addInitScript(block);
    await setup.open();
    await setup.chooseWatch("venu3");
    await setup.pick("s1", "ASCENT");
    expect((await setup.agrees()).places.s1).toBe("ASCENT");
    for (const path of [`/code/#c=${await setup.code()}&w=venu3`, "/help/", "/"]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      if (path.startsWith("/code/")) await expect(page.locator("#code-card")).toBeVisible();
      if (path === "/help/") await page.locator("#help-device").selectOption("venu3");
    }
  });
}

for (const [what, saved] of [["is damaged", "{not json"], ["is nothing", "null"], ["is from an older site", JSON.stringify({ layout: 1, s3: 12 })], ["is a number", "7"],
  ["holds values of the wrong kind", JSON.stringify({ layout: "constructor", s1: "__proto__", s2: [1, 2], s3: null, labels: {}, paceAveraging: "soon", progress: -1, progressGoal: 1e99, graph: 2.5 })]]) {
  test(`the page opens when what the browser remembers ${what}`, async ({ setup, page }) => {
    await page.addInitScript((value) => { if (!sessionStorage.once) { sessionStorage.once = 1; localStorage.setItem("walkerpro.settings", value); localStorage.setItem("walkerpro.device", "a-watch-that-went"); } }, saved);
    await setup.open();
    await setup.agrees();
    await expect(page.locator("#device")).toHaveValue("fenix7");
  });
}

test("bars, rings and goals reach the code", async ({ setup, page }) => {
  const measure = Object.fromEntries(catalogue.progress.map((p) => [p.key.replace("PROGRESS_", ""), p.id]));
  await setup.open();
  await page.locator("#bar-progress").selectOption(String(measure.DISTANCE));
  await page.locator("#goal-progress").fill("12.5");
  await page.locator("#bar-ring").selectOption(String(measure.STEPS));
  await page.locator("#goal-ring").fill("9000");
  let { bars } = await setup.agrees();
  expect(bars).toMatchObject({ progress: { measure: measure.DISTANCE, goal: 12.5 }, ring: { measure: measure.STEPS, goal: 9000 } });
  // Another measure starts without the old one's goal, and nobody can go past the longest goal a code may hold
  await page.locator("#bar-progress").selectOption(String(measure.TIME));
  await page.locator("#goal-ring").fill("99999999");
  ({ bars } = await setup.agrees());
  expect(bars).toMatchObject({ progress: { measure: measure.TIME, goal: 0 }, ring: { goal: catalogue.goalMax } });
  for (const nonsense of ["-5", "0", ""]) {
    await page.locator("#goal-ring").fill(nonsense);
    expect((await setup.agrees()).bars.ring.goal).toBe(0);
  }
  for (const look of await page.locator("#looks button").all()) {
    await look.click();
    await setup.agrees();
  }
});

test("options, targets and interval walking reach the code", async ({ setup, page }) => {
  await setup.open();
  await setup.unfold();
  await page.locator("#units").selectOption("2");
  await page.locator("#paceAveraging").selectOption("30");
  await page.locator("#hrAveraging").selectOption("60");
  await page.locator("#showHrZone").selectOption("0");
  await page.locator("#lineIcons").selectOption("3");
  await page.locator("#target-distanceTarget").fill("42.2");
  await page.locator("#target-waypointLat").fill("-53.38123");
  await page.locator("#target-waypointLon").fill("-1.47362");
  await page.locator("#interval-intervalRounds").fill("8");
  await page.locator("#interval-intervalBrisk").fill("4");
  const shows = await setup.agrees();
  expect(shows.options).toMatchObject({ units: 2, paceAveraging: 30, hrAveraging: 60, showHrZone: false, lineIcons: 3 });
  expect(shows.targets).toMatchObject({ distanceTarget: 42.2, waypointLat: -53.38123, waypointLon: -1.47362 });
  expect(shows.intervals).toEqual([8, 4, 3]);
  // The page shows a pasted code's options as well as its fields
  const code = await setup.code();
  await page.locator("#reset").click();
  await setup.paste(code);
  await expect(page.locator("#units")).toHaveValue("2");
  await expect(page.locator("#lineIcons")).toHaveValue("3");
  await expect(page.locator("#target-waypointLon")).toHaveValue("-1.47362");
  await expect(page.locator("#interval-intervalRounds")).toHaveValue("8");
  expect(await setup.code()).toBe(code);
});

test("nothing typed into a box can make a code the watch turns down", async ({ setup, page }) => {
  test.slow();
  await setup.open();
  await setup.unfold();
  const boxes = await page.locator('input[type="number"]').all();
  expect(boxes.length).toBeGreaterThan(10);
  for (const box of boxes) {
    if (!(await box.isVisible())) continue;
    for (const typed of ["-1", "0", "0.05", "1e9", "123456789012", "181", "3.7", ""]) {
      await box.fill(typed);
      expect(watchApplies(await setup.code()), `${await box.getAttribute("id")}: ${typed}`).not.toBeNull();
    }
  }
  await setup.agrees();
});

test("the code never passes what Garmin's apps take, however much is chosen", async ({ setup, page }) => {
  await setup.open();
  await setup.paste(corpora["1.3"].accepted.find((c) => c.name === "longest").code);
  await expect(page.locator("#import-result")).toContainText("Loaded");
  expect((await setup.code()).length).toBeLessThanOrEqual(256);
  await setup.agrees();
});

test("graphs are offered on watches with room, and a layout too big says so", async ({ setup, page }) => {
  await setup.open();
  await setup.chooseWatch("fr965");
  await page.locator('#graphs [data-graph="1"]').click();
  await setup.chooseLayout("BIG_SCREEN");
  const shows = await setup.agrees();
  expect(shows).toMatchObject({ graph: 1, layout: "BIG_SCREEN" });
  const code = await setup.code();
  const small = watches.find((w) => w.width < 260 && !w.premium);
  await setup.chooseWatch(small.id);
  await expect(page.locator("#device-note")).toContainText("needs a screen at least 416 pixels wide");
  await expect(page.locator('#graphs [data-graph="1"]')).toBeDisabled();
  expect((await setup.agrees()).layout).toBe("CLASSIC_PLUS");
  // The choice of watch changes the picture, never the code
  expect(await setup.code()).toBe(code);
});

test("what shows beside a value reaches the code", async ({ setup, page }) => {
  await setup.open();
  for (const choice of [2, 1, 3, 0]) {
    await setup.openPlace("s1");
    await page.locator(`#show-switch button[data-choice="${choice}"]`).click();
    await page.locator("#picker-close").click();
    expect((await setup.agrees()).beside[1]).toBe(choice);
  }
});

test("colours on a 64-colour watch reach the code", async ({ setup, page }) => {
  await setup.open();
  await setup.chooseWatch("fenix7");
  await setup.openPlace("s3");
  await page.locator("#tab-colour").click();
  await expect(page.locator("#colour-swatches .swatch")).toHaveCount(63);
  await page.locator('#colour-swatches [data-colour="#ff5500"]').click();
  await expect.poll(async () => watchShows(await setup.code(), watchCalled("fenix7")).colours.s3).toBe("#ff5500");
  await page.locator('#colour-swatches [data-colour="#ffffff"]').click();
  await expect.poll(() => setup.code()).toBe(STANDARD);
});

test("colours on an AMOLED watch reach the code, from the wheel too", async ({ setup, page }) => {
  await setup.open();
  await setup.chooseWatch("venu3");
  await setup.openPlace("s3");
  await page.locator("#tab-colour").click();
  const colour = async () => watchShows(await setup.code(), watchCalled("venu3")).colours.s3;
  const box = await page.locator("#wheel").boundingBox();
  await page.locator("#wheel").click({ position: { x: box.width * 0.9, y: box.height * 0.5 } });
  await expect.poll(colour).toMatch(/^#[f][0-9a-f]([0-9a-f])\1/);
  const red = await colour();
  await page.locator("#wheel").press("ArrowRight");
  await page.locator("#wheel").press("ArrowRight");
  await page.locator("#wheel").press("ArrowRight");
  // The code follows a frame later, so the two may differ for a moment
  await expect(async () => {
    const chosen = await colour();
    expect(chosen).not.toBe(red);
    expect(await page.locator("#wheel").getAttribute("aria-valuetext")).toBe(chosen);
  }).toPass({ timeout: 7_000 });
  await page.locator("#picker-close").click();
  await setup.agrees();
});

test("only what the watch in the store understands is offered", async ({ setup, page }) => {
  await setup.open();
  await setup.openPlace("s3");
  const offered = await page.locator("#picker .option").evaluateAll((all) => all.map((o) => Number(o.dataset.id)).filter(Boolean));
  const known = new Map(live.catalogue.fields.map((f) => [f.id, f.key]));
  const beyond = offered.filter((id) => !known.has(id));
  expect(beyond, `fields newer than ${live.version}: hide them behind BETA_FIELDS until that watch is live, then freeze its catalogue (walker-pro README, Setup codes)`).toEqual([]);
  expect(offered.length).toBeGreaterThanOrEqual(live.catalogue.fields.length);
  await page.locator("#picker-close").click();
  const count = (selector) => page.locator(selector).count();
  expect(await count("#layouts [data-layout]")).toBe(live.catalogue.layouts.length);
  expect(await count("#graphs [data-graph]")).toBe(live.catalogue.graphs.length);
  expect(await count("#bar-progress option")).toBe(live.catalogue.progress.length);
});

test("usage counts never carry the waypoint, and Copy works for people who opted out", async ({ setup, page, seen }) => {
  await setup.open();
  await setup.unfold();
  await page.locator("#target-waypointLat").fill("53.38123");
  await page.locator("#target-waypointLon").fill("-1.47362");
  await page.locator("#copy").click();
  await expect.poll(() => seen.beacons.length).toBe(1);
  const [sent] = seen.beacons;
  expect(sent).toMatchObject({ url: "https://walker-pro-api.wwarby.com/event", action: "copy", device: "fenix7", lang: "en" });
  expect(watchApplies(sent.code)).toMatchObject({ waypointLat: 0, waypointLon: 0 });
  expect(watchApplies(seen.copied[0])).toMatchObject({ waypointLat: 53.38123, waypointLon: -1.47362 });
  await page.evaluate(() => localStorage.setItem("usage-analytics-opt-out", "1"));
  await page.reload();
  await page.locator("#copy").click();
  await expect.poll(() => seen.copied.length).toBe(2);
  expect(seen.beacons.length).toBe(1);
});

test("nothing on the setup and code pages shuts out people using assistive technology", async ({ setup, page }) => {
  test.slow();
  const problems = async () => {
    // Colours are only themselves once the phone's picker has finished sliding up
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
    return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`);
  };
  await setup.open();
  expect(await problems()).toEqual([]);
  await setup.openPlace("s1");
  expect(await problems()).toEqual([]);
  await page.goto(`/code/#c=${STANDARD}&w=fenix7`);
  await expect(page.locator("#code-watch svg")).toBeVisible();
  expect(await problems()).toEqual([]);
});

// ---------- Everything, once ----------

test("every field can be picked, and the watch shows that field @exhaustive", async ({ setup, page }) => {
  test.setTimeout(120_000);
  await setup.open();
  // Clicked from inside the page: a hundred fields through the browser's own mouse take minutes
  const picked = await page.evaluate(async (ids) => {
    const out = [];
    const picker = document.querySelector("#picker");
    for (const id of ids) {
      document.querySelector('.slot-button[data-target="s3"]').click();
      const closed = new Promise((done) => picker.addEventListener("close", done, { once: true }));
      picker.querySelector(`.option[data-id="${id}"]`).click();
      await closed;
      out.push([document.querySelector("#code").textContent, document.querySelector('#slots [data-target="s3"] .name').textContent]);
    }
    return out;
  }, catalogue.fields.map((f) => f.id));
  for (const [i, f] of catalogue.fields.entries()) {
    const [code, name] = picked[i];
    expect(watchShows(code, watchCalled("fenix7")).places.s3, f.key).toBe(f.key);
    expect(name).toBe(f.name);
  }
});

for (const layout of catalogue.layouts) {
  test(`every place on ${layout.key} takes its own field @exhaustive`, async ({ setup }) => {
    await setup.open();
    await setup.chooseWatch("fr965");
    await setup.chooseLayout(layout.key);
    const places = Object.keys((await setup.agrees()).places);
    const wanted = Object.fromEntries(places.map((place, i) => [place, catalogue.fields[(i * 7 + 3) % catalogue.fields.length].key]));
    for (const [place, key] of Object.entries(wanted)) await setup.pick(place, key);
    expect((await setup.agrees()).places).toEqual(wanted);
  });
}

test("every watch can be chosen, and the page still agrees with it @exhaustive", async ({ setup }) => {
  test.setTimeout(180_000);
  await setup.open();
  await setup.paste(corpora["1.3"].accepted.find((c) => c.name.startsWith("random")).code);
  const code = await setup.code();
  for (const { id } of watches) {
    await setup.chooseWatch(id);
    await setup.agrees();
    expect(await setup.code(), id).toBe(code);
  }
});

for (const [version, corpus] of Object.entries(corpora)) {
  test(`every code ${version} gave out opens for editing and means the same to the watch @exhaustive`, async ({ setup, page }) => {
    test.setTimeout(180_000);
    await setup.open();
    const cases = [...corpus.accepted, ...(corpus.older || []), ...(corpus.newer || [])];
    const rewritten = await page.evaluate((codes) => codes.map((code) => {
      document.querySelector("#import").value = code;
      document.querySelector("#load").click();
      return [document.querySelector("#import-result").textContent, document.querySelector("#code").textContent];
    }), cases.map((c) => c.code));
    for (const [i, { name, code }] of cases.entries()) {
      const [said, now] = rewritten[i];
      expect(said, name).toContain("Loaded");
      // Beta 15's 16-bit colours are written back as the nearest colour of today's: everything else stays exactly
      const same = (c) => Object.fromEntries(Object.entries(watchApplies(c)).filter(([p, v]) => !/(Colour|Rgb)$/.test(p) || !beta15(code, p)));
      expect(same(now), name).toEqual(same(code));
    }
  });
}
const beta15 = (code, property) => (watchApplies(code)[property.replace(/Rgb$/, "Colour")] ?? 0) >= 65;
