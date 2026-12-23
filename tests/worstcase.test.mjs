// The longest setup code this site can write: node --test tests/
//
// Every setting at the longest value the site lets anyone give it, every place in a 12-bit colour. It must fit the
// 256 characters Garmin Express on the Mac takes (catalogue longestCode; walker-pro scripts/test_setup_code.py
// WorstCase checks the same). A setting this test doesn't know fails it: add it at its longest value, never a typical
// one. If the code no longer fits, follow walker-pro README.md ("When the longest code stops fitting").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encode, decode } from "../assets/js/setupcode.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const catalogue = JSON.parse(read("../assets/data/catalogue.json"));
const page = read("../_layouts/setup.html");

// The largest option of one of the setup page's menus
function largestOption(id) {
  const menu = page.match(new RegExp(`<select id="${id}">([\\s\\S]*?)</select>`));
  assert.ok(menu, `no ${id} menu on the setup page`);
  return Math.max(...[...menu[1].matchAll(/value="(\d+)"/g)].map((m) => Number(m[1])));
}

function longestSetup() {
  const maxId = (list) => Math.max(...list.map((item) => item.id));
  const field = maxId(catalogue.fields);
  const bodySlots = Math.max(...catalogue.layouts.flatMap((l) => l.bands.flatMap((b) => b.slots)));
  const longest = {
    layout: maxId(catalogue.layouts),
    graph: maxId(catalogue.graphs),
    secondLineShade: maxId(catalogue.shades),
    lineIcons: catalogue.lineIcons.top | catalogue.lineIcons.bottom,
    labels: catalogue.show.length ** bodySlots - 1,
    units: largestOption("units"),
    paceAveraging: largestOption("paceAveraging"),
    hrAveraging: largestOption("hrAveraging"),
    showHrZone: 1,
    icons: 127, // retired: the site keeps what an old code held, one byte whatever it was
  };
  for (const bar of catalogue.progressBars) Object.assign(longest, { [bar.property]: maxId(catalogue.progress), [bar.goal]: catalogue.goalMax });
  for (const target of catalogue.targets) longest[target.property] = target.max;
  for (const interval of catalogue.intervals) longest[interval.property] = interval.max;
  for (const place of catalogue.colours.places) {
    if (place !== "top" && place !== "bottom") longest[place] = field;
    // The site writes a place's Colour (palette) or its Rgb (any other colour, the longer), never both
    Object.assign(longest, { [`${place}Colour`]: 0, [`${place}Rgb`]: 0x1000 });
  }
  Object.assign(longest, { top: field, bottom: field });
  return longest;
}

test("the worst case covers every setting", () => {
  assert.deepEqual(Object.keys(longestSetup()).sort(), catalogue.setupKeys.map((k) => k.property).sort());
});

test("the longest code the site can write fits every watch's settings box", () => {
  const code = encode(longestSetup(), catalogue.setupKeys);
  assert.ok(code.length <= catalogue.longestCode, `the longest code is ${code.length} characters`);
  assert.equal(decode(code, catalogue.setupKeys).t9Rgb, 0x1000);
});
