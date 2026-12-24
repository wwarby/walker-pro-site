// The watch drawings in real fonts: every number and name of every field stays on the screen, in every place, on every
// shape of screen. Only one browser is needed for the sums, so this is @exhaustive.
import { test, expect, catalogue, watches, corpora } from "./site.mjs";

const shapes = [...new Map(watches.map((d) => [`${d.shape} ${d.width}x${d.height} ${d.premium} ${d.scaledLabels}`, d])).values()];

test("every field in every place, layout and screen shape @exhaustive", async ({ setup, page }) => {
  test.setTimeout(600_000);
  await setup.open();
  await page.evaluate(() => document.fonts.ready);
  const found = await page.evaluate(async ({ shapes, catalogue, code }) => {
    const { renderWatch } = await import("/assets/js/watch.js");
    const { decode } = await import("/assets/js/setupcode.js");
    const standard = decode(code, catalogue.setupKeys);
    const host = document.body.appendChild(document.createElement("div"));
    // Both rings and both bars on, so the text has the least room it can have
    const measures = catalogue.progress.filter((p) => p.key !== "PROGRESS_NONE").map((p) => p.id);
    const busy = Object.fromEntries(catalogue.progressBars.flatMap((b, i) => [[b.property, measures[i % measures.length]], [b.goal, 10]]));
    const bad = [];
    let worst = -Infinity, drawn = 0;
    for (const device of shapes) {
      for (const layout of catalogue.layouts) {
        for (let first = 0; first < catalogue.fields.length; first++) {
          // Each turn moves every field along a place, so each is seen in each
          const places = Object.fromEntries(catalogue.colours.places.map((p, i) => [p, catalogue.fields[(first + i) % catalogue.fields.length].id]));
          const metric = first % 2 === 0;
          for (const [labels, extras] of [[0, {}], [0xffffff, busy]]) {
            host.innerHTML = renderWatch({
              catalogue, width: device.width, height: device.height, shape: device.shape, scaledLabels: device.scaledLabels, metric, iconBase: "/assets/icons/",
              settings: { ...standard, ...places, ...extras, labels, layout: layout.id }, graph: 0,
            });
            const drawing = host.firstElementChild;
            drawing.setAttribute("width", "520");
            const [, , w, h] = drawing.getAttribute("viewBox").split(" ").map(Number);
            drawn++;
            for (const text of drawing.querySelectorAll("text")) {
              if (!text.textContent.trim()) continue;
              const b = text.getBBox(), size = Number(text.getAttribute("font-size"));
              // The box a font reports has room above and below the letters: the ink of digits and capitals is this much
              const top = b.y + b.height / 2 - size * 0.34, bottom = b.y + b.height / 2 + size * 0.34;
              let by = Math.max(-b.x, b.x + b.width - w, -top, bottom - h);
              if (device.shape !== "rectangle") by = Math.max(by, ...[[b.x, top], [b.x + b.width, top], [b.x, bottom], [b.x + b.width, bottom]].map(([x, y]) => Math.hypot(x - w / 2, y - h / 2) - w / 2));
              worst = Math.max(worst, by);
              if (by > 1) bad.push(`${device.id} ${layout.key} from ${catalogue.fields[first].key}${extras === busy ? " (bars, names)" : ""}: "${text.textContent}" ${by.toFixed(1)} over`);
            }
          }
        }
      }
    }
    return { bad: bad.slice(0, 40), count: bad.length, worst, drawn };
  }, { shapes, catalogue, code: corpora["1.3"].accepted[0].code });
  console.log(`${found.drawn} drawings, the closest text ${(-found.worst).toFixed(1)} inside the screen`);
  expect(found.bad, `${found.count} drawings spill`).toEqual([]);
});
