// The colour of each value on the screen, as the watch reads it from a setup code (catalogue.colours; walker-pro
// scripts/catalogue.py, COLOUR_PLACES, and source/Theme.mc colour()). Each place on the screen (top, s1..s13, t6..t9,
// bottom) has two settings. "<place>Colour" holds:
//   0                 the default: white, or a second line's grey (secondLineShade)
//   1 to 64           1 + a colour of the 64-colour palette (red, green and blue each 0, 0x55, 0xAA or 0xFF, as
//                     index 16r + 4g + b): what memory-in-pixel watches show, and the shortest in a code
//   65 to 65 + 65535  65 + a 16-bit colour: only beta 15 wrote these. Still read, never written: a code loaded with
//                     one is moved to the 12-bit colour nearest it (normaliseColours)
// "<place>Rgb" holds 1 + a 12-bit colour (4 bits each of red, green and blue), for any other colour on an AMOLED watch,
// and wins over Colour when set. The site writes one of the two. Codes leave colours at 0 out, so a screen with no
// colours chosen keeps the code it always had.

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

// The colour an Rgb setting means, or null for the default (and anything a watch wouldn't read)
export function rgbColourOf(value) {
  value = Number(value) || 0;
  if (value < 1 || value > 0x1000) return null;
  const c = value - 1;
  return hex(((c >> 8) & 15) * 0x110000 + ((c >> 4) & 15) * 0x1100 + (c & 15) * 0x11);
}

function rgbValue(colour) {
  const [r, g, b] = rgbOf(colour).map((c) => Math.round(c / 17));
  return 1 + ((r << 8) | (g << 4) | b);
}

// The colour a watch showing `count` colours (devices.json colours: 64 or 65536) is given for any colour: the nearest
// palette colour, or the nearest 12-bit colour (what codes carry for AMOLED watches)
export function snap(colour, count) {
  if (count <= 64) return PALETTE[nearestPaletteIndex(colour)];
  return rgbColourOf(rgbValue(colour));
}

// The two settings for a colour on a watch showing `count` colours: a palette colour where that's what the watch is
// given (the shorter code), else the 12-bit colour. fallback is the place's default colour: choosing it gives 0s.
export function valueFor(colour, count, fallback) {
  const shown = snap(colour, count);
  if (shown === fallback) return { colour: 0, rgb: 0 };
  const index = PALETTE.indexOf(shown);
  if (index >= 0) return { colour: PALETTE_FIRST + index, rgb: 0 };
  if (count <= 64) return { colour: PALETTE_FIRST + nearestPaletteIndex(shown), rgb: 0 };
  return { colour: 0, rgb: rgbValue(shown) };
}

// The setting properties for a place on the screen ("s3" -> "s3Colour", "s3Rgb")
export const colourProperty = (place) => `${place}Colour`;
export const rgbProperty = (place) => `${place}Rgb`;

// Stores a colour (or null for the default) as a place's settings
export function setPlaceColour(settings, place, colour, count, fallback) {
  const value = colour ? valueFor(colour, count, fallback) : { colour: 0, rgb: 0 };
  settings[colourProperty(place)] = value.colour;
  settings[rgbProperty(place)] = value.rgb;
}

// The colour a place's settings give the watch, or null for its default: a set Rgb wins, as on the watch
export function chosenColour(settings, place) {
  return rgbColourOf(settings[rgbProperty(place)]) || colourOf(settings[colourProperty(place)]);
}

// What a place's value is drawn in on a watch showing `count` colours, or null for its default
export function shownColour(settings, place, count) {
  const chosen = chosenColour(settings, place);
  return chosen ? snap(chosen, count) : null;
}

// How many colours a watch shows (devices.json)
export const coloursOn = (device) => device.colours || (device.amoled ? 65536 : 64);

// The grey (or white) of second lines with no colour of their own: secondLineShade, light grey if it's unknown
export const secondLineShade = (settings, shades) => (shades.find((s) => s.id === Number(settings.secondLineShade)) || shades[1]).colour;

// Every colour of a setup as one watch shows it, for renderWatch. Any page drawing someone's setup needs these
export function drawnColours(settings, catalogue, device) {
  return {
    secondLineColour: secondLineShade(settings, catalogue.shades),
    colour: (place) => shownColour(settings, place, coloursOn(device)),
  };
}

// Moves beta 15's 16-bit colours (Colour 65 and up) to the settings the site writes now, the nearest 12-bit or palette
// colour, so a loaded code is written back in today's shorter form. Changes nothing else.
export function normaliseColours(settings, places) {
  for (const place of places) {
    const value = Number(settings[colourProperty(place)]) || 0;
    if (value < DEEP_FIRST) continue;
    const rgb = Number(settings[rgbProperty(place)]) || 0;
    const colour = rgbColourOf(rgb) ? null : colourOf(value);
    settings[colourProperty(place)] = 0;
    if (colour) setPlaceColour(settings, place, colour, 65536, null);
  }
  return settings;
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
