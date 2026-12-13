// Colours: node --test tests/
//
// Each value's colour is a setup code setting ("<place>Colour", assets/js/colours.js). These tests hold the site to the
// app repo's reference encoder (scripts/setup_code.py) and the watch (source/Theme.mc colour()).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encode, decode } from "../assets/js/setupcode.js";
import { PALETTE, colourOf, snap, valueFor, shownColour, paletteGrid, hsvToHex, hexToHsv, WHITE } from "../assets/js/colours.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalogue = read("../assets/data/catalogue.json");
const codes = read("./fixtures/setup-codes-1.0.json");
const { setupKeys } = catalogue;
const plain = () => decode(codes.accepted.find((c) => c.canonical).code, setupKeys);

test("every place on the screen has a colour, at its default in every 1.0 code", () => {
  const colourKeys = setupKeys.filter((k) => k.type === "colour");
  assert.deepEqual(colourKeys.map((k) => k.property), catalogue.colours.places.map((p) => `${p}Colour`));
  for (const k of colourKeys) assert.ok(k.key >= 128 && k.key < 256 && k.absent === 0, k.property);
  for (const { name, code } of codes.accepted) {
    const decoded = decode(code, setupKeys);
    for (const k of colourKeys) assert.equal(decoded[k.property], 0, `${name}: ${k.property}`);
  }
});

test("colours at their default are left out of a code", () => {
  const settings = plain();
  const withoutColours = Object.fromEntries(Object.entries(settings).filter(([p]) => !p.endsWith("Colour")));
  assert.equal(encode(settings, setupKeys), encode(withoutColours, setupKeys));
});

test("chosen colours are written as the reference encoder writes them", () => {
  // python3 scripts/setup_code.py topColour=2081 s3Colour=49 t8Colour=63584 bottomColour=64 (and the watch's test)
  const settings = { ...decode("AQAAAQECQQMBBAUFAAYBBwAIAAoNCwkMDA0lDgIPGBAtETgSNxMdFAQVPhZAJBolLiY5JzwoACkAKgArACwALQAuAC8AMAAxADIAMwM0gNHKCDWA0coINgA3ADgDOQM6AD4BHg", setupKeys) };
  Object.assign(settings, { topColour: 2081, s3Colour: 49, t8Colour: 63584, bottomColour: 64 });
  const code = encode(settings, setupKeys);
  assert.equal(code, "AQAAAQECQQMBBAUFAAYBBwAIAAoNCwkMDA0lDgIPGBAtETgSNxMdFAQVPhZAJBolLiY5JzwoACkAKgArACwALQAuAC8AMAAxADIAMwM0gNHKCDWA0coINgA3ADgDOQM6AD4BgKEQgzGQ4PADkkB-");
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

test("a colour becomes the setting its watch can show, the shortest one where it can", () => {
  // 64-colour watches: the nearest palette colour
  assert.equal(valueFor("#ff1010", 64, WHITE), 1 + 16 * 3);
  assert.equal(colourOf(valueFor("#3c7bd8", 64, WHITE)), snap("#3c7bd8", 64));
  // The default colour is 0, wherever it was picked from
  assert.equal(valueFor("#ffffff", 64, WHITE), 0);
  assert.equal(valueFor("#fefefe", 65536, WHITE), 0);
  assert.equal(valueFor("#aaaaaa", 64, "#aaaaaa"), 0);
  assert.equal(valueFor("#aaaaaa", 64, WHITE), 1 + 16 * 2 + 4 * 2 + 2);
  // 16-bit watches: palette colours stay palette colours (two bytes), anything else is the 16-bit colour (four)
  assert.equal(valueFor("#ff0000", 65536, WHITE), 1 + 16 * 3);
  const value = valueFor("#3c7bd8", 65536, WHITE);
  assert.ok(value >= 65);
  assert.equal(colourOf(value), snap("#3c7bd8", 65536));
  // Every 16-bit colour round-trips
  for (let c = 0; c <= 0xffff; c += 97) {
    const colour = colourOf(65 + c);
    assert.equal(colourOf(valueFor(colour, 65536, null)), colour);
  }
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
