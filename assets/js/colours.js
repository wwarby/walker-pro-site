// The colour of each value on the screen, as the watch reads it from a setup code (catalogue.colours; walker-pro
// scripts/catalogue.py, COLOUR_PLACES, and source/Theme.mc colour()). Each place on the screen (top, s1..s13, t6..t9,
// bottom) has a "<place>Colour" setting holding one number:
//   0                 the default: white, or a second line's grey (secondLineShade)
//   1 to 64           1 + a colour of the 64-colour palette (red, green and blue each 0, 0x55, 0xAA or 0xFF, as
//                     index 16r + 4g + b): what memory-in-pixel watches show, and the shortest in a code
//   65 to 65 + 65535  65 + a 16-bit colour (5 bits red, 6 green, 5 blue): what AMOLED watches show
// Codes leave colours at 0 out, so a screen with no colours chosen keeps the code it always had.

export const PALETTE_FIRST = 1;
export const DEEP_FIRST = 65;
const LEVELS = [0x00, 0x55, 0xaa, 0xff];

export const WHITE = "#ffffff";
export const PALETTE = Array.from({ length: 64 }, (_, i) => hex((LEVELS[(i >> 4) & 3] << 16) | (LEVELS[(i >> 2) & 3] << 8) | LEVELS[i & 3]));

function hex(rgb) {
  return `#${rgb.toString(16).padStart(6, "0")}`;
}

export function rgbOf(colour) {
  const n = parseInt(colour.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// The colour a setting means, or null for the default (and for anything a watch wouldn't read)
export function colourOf(value) {
  value = Number(value) || 0;
  if (value >= PALETTE_FIRST && value < DEEP_FIRST) return PALETTE[value - PALETTE_FIRST];
  if (value >= DEEP_FIRST && value <= DEEP_FIRST + 0xffff) {
    const c = value - DEEP_FIRST;
    const r = c >> 11;
    const g = (c >> 5) & 63;
    const b = c & 31;
    return hex((((r << 3) | (r >> 2)) << 16) | (((g << 2) | (g >> 4)) << 8) | ((b << 3) | (b >> 2)));
  }
  return null;
}

// Perceptual distance (redmean): close enough to pick the palette colour that looks nearest
function distance(a, b) {
  const [r1, g1, b1] = rgbOf(a);
  const [r2, g2, b2] = rgbOf(b);
  const rm = (r1 + r2) / 2;
  return (2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2;
}

export function nearestPaletteIndex(colour) {
  let best = 0;
  for (let i = 1; i < PALETTE.length; i++) if (distance(colour, PALETTE[i]) < distance(colour, PALETTE[best])) best = i;
  return best;
}

// The colour a watch showing `count` colours (devices.json colours: 64 or 65536) draws for any colour
export function snap(colour, count) {
  if (count <= 64) return PALETTE[nearestPaletteIndex(colour)];
  return colourOf(deepValue(colour));
}

function deepValue(colour) {
  const [r, g, b] = rgbOf(colour);
  return DEEP_FIRST + ((Math.round((r * 31) / 255) << 11) | (Math.round((g * 63) / 255) << 5) | Math.round((b * 31) / 255));
}

// The setting for a colour on a watch showing `count` colours: a palette colour where that's what the watch shows
// (the shorter code), else the 16-bit colour. fallback is the place's default colour: choosing it gives 0.
export function valueFor(colour, count, fallback) {
  const shown = snap(colour, count);
  if (shown === fallback) return 0;
  const index = PALETTE.indexOf(shown);
  if (index >= 0) return PALETTE_FIRST + index;
  if (count <= 64) return PALETTE_FIRST + nearestPaletteIndex(shown);
  return deepValue(shown);
}

// The setting property for a place on the screen ("s3" -> "s3Colour")
export const colourProperty = (place) => `${place}Colour`;

// What a place's value is drawn in on a watch showing `count` colours, or null for its default
export function shownColour(settings, place, count) {
  const chosen = colourOf(settings[colourProperty(place)]);
  return chosen ? snap(chosen, count) : null;
}

// --- Colour maths for the colour wheel ---

export function hsvToHex(h, s, v) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return hex((f(5) << 16) | (f(3) << 8) | f(1));
}

export function hexToHsv(colour) {
  const [r, g, b] = rgbOf(colour).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, max ? d / max : 0, max];
}

// The 64 colours in an order that reads well as a grid: the greys from white down, then the colours in three groups,
// bright, mid and dark, each from the most vivid to the softest and round the colour wheel. Black is left out: on
// Walker Pro's black screen it would hide the value.
export function paletteGrid() {
  const greys = PALETTE.filter((c) => new Set(rgbOf(c)).size === 1 && c !== "#000000").reverse();
  const sorted = (v) => PALETTE.filter((c) => !greys.includes(c) && c !== "#000000")
    .map((c) => ({ c, hsv: hexToHsv(c) }))
    .filter((x) => Math.round(x.hsv[2] * 3) === v)
    .sort((a, b) => Math.round(b.hsv[1] * 3) - Math.round(a.hsv[1] * 3) || a.hsv[0] - b.hsv[0])
    .map((x) => x.c);
  return { greys, groups: [sorted(3), sorted(2), sorted(1)] };
}
