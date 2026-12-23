// Colours: node --test tests/
//
// Each value's colour is two setup code settings ("<place>Colour" and "<place>Rgb", assets/js/colours.js). These tests hold the site to the
// app repo's reference encoder (scripts/setup_code.py) and the watch (source/Theme.mc colour()).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encode, decode } from "../assets/js/setupcode.js";
import { PALETTE, colourOf, rgbColourOf, snap, valueFor, shownColour, setPlaceColour, normaliseColours, paletteGrid, hsvToHex, hexToHsv, WHITE } from "../assets/js/colours.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalogue = read("../assets/data/catalogue.json");
const codes = read("./fixtures/setup-codes-1.0.json");
const { setupKeys } = catalogue;
const plain = () => decode(codes.accepted.find((c) => c.canonical).code, setupKeys);

test("every place on the screen has a colour, at its default in every 1.0 code", () => {
  const colourKeys = setupKeys.filter((k) => k.type === "colour");
  assert.deepEqual(colourKeys.map((k) => k.property), [...catalogue.colours.places.map((p) => `${p}Colour`), ...catalogue.colours.places.map((p) => `${p}Rgb`)]);
  for (const k of colourKeys) assert.ok(k.key >= 128 && k.key < 256 && k.absent === 0, k.property);
  for (const { name, code } of codes.accepted) {
    const decoded = decode(code, setupKeys);
    for (const k of colourKeys) assert.equal(decoded[k.property], 0, `${name}: ${k.property}`);
  }
});

test("colours at their default are left out of a code", () => {
  const settings = plain();
  const withoutColours = Object.fromEntries(Object.entries(settings).filter(([p]) => !/(Colour|Rgb)$/.test(p)));
  assert.equal(encode(settings, setupKeys), encode(withoutColours, setupKeys));
});

test("beta 15's colours are read and written as the reference encoder writes them", () => {
  // python3 scripts/setup_code.py topColour=2081 s3Colour=49 t8Colour=63584 bottomColour=64 (and the watch's test), from a 1.2
  // default code (no lineIcons: written back with it at 0)
  const settings = { ...decode("AQAAAQECQQMBBAUFAAYBBwAIAAoNCwkMDA0lDgIPGBAtETgSNxMdFAQVPhZAJBolLiY5JzwoACkAKgArACwALQAuAC8AMAAxADIAMwM0gNHKCDWA0coINgA3ADgDOQM6AD4BHg", setupKeys) };
  Object.assign(settings, { topColour: 2081, s3Colour: 49, t8Colour: 63584, bottomColour: 64 });
  const code = encode(settings, setupKeys);
  assert.equal(code, "AQAAAQECQQMBBAUFAAYBBwAIAAoNCwkMDA0lDgIPGBAtETgSNxMdFAQVPhZAJBolLiY5JzwoACkAKgArACwALQAuAC8AMAAxADIAMwM0gNHKCDWA0coINgA3ADgDOQM6AD4BPwCAoRCDMZDg8AOSQFk");
  assert.deepEqual(decode(code, setupKeys), settings);
});

test("colour numbers mean what they mean on the watch", () => {
  assert.equal(colourOf(0), null);
  assert.equal(colourOf(1), "#000000");
  assert.equal(colourOf(1 + 16 * 3), "#ff0000");
  assert.equal(colourOf(1 + 4 * 2 + 1), "#00aa55");
  assert.equal(colourOf(64), "#ffffff");
  assert.equal(colourOf(65), "#000000");
  assert.equal(colourOf(65 + 0xf800), "#ff0000");
  assert.equal(colourOf(65 + 0x07e0), "#00ff00");
  assert.equal(colourOf(65 + 0x001f), "#0000ff");
  assert.equal(colourOf(65 + 0xffff), "#ffffff");
  assert.equal(colourOf(66 + 0xffff), null);
  assert.equal(PALETTE.length, 64);
  assert.equal(new Set(PALETTE).size, 64);
});

test("12-bit colours are written as the reference encoder writes them", () => {
  // python3 scripts/setup_code.py topRgb=292 s3Colour=49 t8Rgb=4096 (and the watch's RGB_SETUP_CODE)
  const settings = { ...plain(), topRgb: 1 + 0x123, s3Colour: 49, t8Rgb: 0x1000 };
  const code = encode(settings, setupKeys);
  assert.equal(code, "AQAAAQECQQMBBAUFAAYBBwAIAAoNCwkMDA0lDgIPGBAtETgSNxMdFAQVPhZAJBolLiY5JzwoACkAKgArACwALQAuAC8AMAAxADIAMwM0gNHKCDWA0coINgA3ADgDOQM6AD4BPwCDMZOkAqOAIJY");
  assert.deepEqual(decode(code, setupKeys), settings);
});

test("a colour becomes the settings its watch is given, the shortest where it can", () => {
  const value = (colour, count, fallback) => valueFor(colour, count, fallback);
  // 64-colour watches: the nearest palette colour
  assert.deepEqual(value("#ff1010", 64, WHITE), { colour: 1 + 16 * 3, rgb: 0 });
  assert.equal(colourOf(value("#3c7bd8", 64, WHITE).colour), snap("#3c7bd8", 64));
  // The default colour is 0, wherever it was picked from
  assert.deepEqual(value("#ffffff", 64, WHITE), { colour: 0, rgb: 0 });
  assert.deepEqual(value("#fefefe", 65536, WHITE), { colour: 0, rgb: 0 });
  assert.deepEqual(value("#aaaaaa", 64, "#aaaaaa"), { colour: 0, rgb: 0 });
  assert.deepEqual(value("#aaaaaa", 64, WHITE), { colour: 1 + 16 * 2 + 4 * 2 + 2, rgb: 0 });
  // AMOLED watches: palette colours stay palette colours (two bytes), anything else is a 12-bit colour (three)
  assert.deepEqual(value("#ff0000", 65536, WHITE), { colour: 1 + 16 * 3, rgb: 0 });
  assert.deepEqual(value("#3c7bd8", 65536, WHITE), { colour: 0, rgb: 1 + 0x47d });
  assert.equal(rgbColourOf(1 + 0x47d), snap("#3c7bd8", 65536));
  // Every 12-bit colour round-trips
  for (let c = 0; c < 0x1000; c++) {
    const colour = rgbColourOf(1 + c);
    const { colour: palette, rgb } = value(colour, 65536, null);
    assert.equal(rgb ? rgbColourOf(rgb) : colourOf(palette), colour);
  }
});

test("a place's 12-bit colour wins, and a new pick replaces both settings", () => {
  const settings = { s3Colour: 1 + 16 * 3, s3Rgb: 1 + 0x0f0 };
  assert.equal(shownColour(settings, "s3", 65536), "#00ff00");
  setPlaceColour(settings, "s3", "#0000ff", 65536, WHITE);
  assert.deepEqual(settings, { s3Colour: 1 + 3, s3Rgb: 0 });
  setPlaceColour(settings, "s3", null, 65536, WHITE);
  assert.deepEqual(settings, { s3Colour: 0, s3Rgb: 0 });
});

test("beta 15's 16-bit colours move to today's shorter settings when a code is loaded", () => {
  const settings = { s3Colour: 65 + 0xf81f, s4Colour: 65 + 0x3d5b, s5Colour: 65 + 0xf800, s6Colour: 65 + 0x1234, s6Rgb: 1 + 0x0f0, s7Colour: 12 };
  normaliseColours(settings, ["s3", "s4", "s5", "s6", "s7"]);
  assert.deepEqual(settings, { s3Colour: 1 + 16 * 3 + 3, s3Rgb: 0, s4Colour: 0, s4Rgb: 1 + 0x3ad, s5Colour: 1 + 16 * 3, s5Rgb: 0, s6Colour: 0, s6Rgb: 1 + 0x0f0, s7Colour: 12 });
});

test("a place shows its chosen colour as the watch can show it, or null for the default", () => {
  const settings = { s3Colour: 65 + 0xf81f, s4Colour: 0 };
  assert.equal(shownColour(settings, "s3", 65536), "#ff00ff");
  assert.equal(shownColour(settings, "s3", 64), "#ff00ff");
  assert.equal(shownColour(settings, "s4", 64), null);
});

test("the palette grid shows every colour once, black left out", () => {
  const { greys, groups } = paletteGrid();
  assert.deepEqual([...greys, ...groups.flat()].sort(), PALETTE.filter((c) => c !== "#000000").sort());
  assert.deepEqual(groups.map((g) => g.length), [36, 18, 6]);
});

test("the colour wheel's maths round-trips", () => {
  for (const colour of ["#ff0000", "#00ff00", "#0000ff", "#aa5500", "#ffffff", "#123456"]) {
    assert.equal(hsvToHex(...hexToHsv(colour)), colour);
  }
});
