// Draws a Walker Pro screen as SVG, following the watch's own layout rules (source/WalkerLayout.mc): the same
// band shares, the same fallback to a smaller layout on narrow screens, and text shrunk until it fits.

import { formatValue, shortValue, unitSuffix, iconFile } from "./fields.js";

const TOP_SHARE = 0.128;
const BOTTOM_SHARE = 0.138;
const SHARES = { row: 0.17, large: 0.314, small: 0.25, graph: 0.2 };
const FONT = '"Roboto Condensed", "Roboto", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
// Font size per pixel of cap height, roughly, for the stack above
const EM_PER_CAP = 1.4;

// Battery colours by charge, as in the original Walker: red below 10%, orange below 20%, green from 20%. The
// green and red are deep enough for white text (5.1:1 and 5.9:1); orange takes black text (11:1).
const BATTERY = { green: "#008000", orange: "#ffaa00", red: "#cc0000" };

// Black or white, whichever has the higher WCAG contrast on the colour
function textOn(hex) {
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? "#000000" : "#ffffff";
}
// label: every label, white like the values (Theme.LABEL)
const COLORS = { text: "#ffffff", grey: "#8a8a8a", divider: "#9a9a9a", progress: "#29d65f", label: "#ffffff" };

// Progress measures: a sample fill for the preview, and the watch's colour for each (source/Progress.mc)
const PROGRESS_SAMPLE = {
  PROGRESS_STEP_GOAL: [0.75, "#00ff00"],
  PROGRESS_STEPS: [0.23, "#00ff00"],
  PROGRESS_DISTANCE: [0.62, "#00aaff"],
  PROGRESS_TIME: [0.36, "#ffaa00"],
  PROGRESS_ASCENT: [0.45, "#00ff00"],
  PROGRESS_CALORIES: [0.4, "#ff5500"],
  PROGRESS_CALORIES_TODAY: [0.7, "#ff5500"],
  PROGRESS_INTENSITY_WEEK: [0.55, "#ff00ff"],
  PROGRESS_FLOORS: [0.7, "#00ff00"],
  PROGRESS_LAP_DISTANCE: [0.88, "#00aaff"],
  PROGRESS_LAP_TIME: [0.67, "#ffaa00"],
  PROGRESS_HEART_RATE: [0.6, "#ff0000"],
  PROGRESS_BODY_BATTERY: [0.72, "#00ff00"],
  PROGRESS_BATTERY: [0.81, "#00ff00"],
};
// Stepped measures: [end, colour] steps along the bar and where the marker sits (null for none). The sample
// zones are 95-190 bpm in equal steps with the heart rate at 140; the sample times favour zones 2-3.
const ZONE_COLOURS = ["#555555", "#aaaaaa", "#00aaff", "#00aa00", "#ffaa00", "#ff0000"];
const steps = (sizes) => {
  const total = sizes.reduce((a, b) => a + b, 0);
  let sum = 0;
  return sizes.map((size, z) => [(sum += size) / total, ZONE_COLOURS[z], size]).filter((s) => s[2] > 0);
};
const STEPPED_SAMPLE = {
  PROGRESS_HR_ZONES: [steps([0, 19, 19, 19, 19, 19]), (140 - 95) / 95],
  PROGRESS_TIME_IN_ZONES: [steps([300, 900, 1500, 1200, 400, 100]), null],
};
const RING_TRACK = "#555555";

// Graph band (source-premium/Graphs.mc): a made-up walk for each kind, with a gap where the reading dropped out
const GRAPH_SAMPLES = {
  1: [212, 218, 226, 240, 255, 262, 270, 288, 301, 315, 322, 336, 350, 371, 390, 402, 418, 431, 446, 458, 470, 482, 495, 510, 524, 536, 549, 560, 571, 582, null, 597, 604, 611, 620, 626, 631, 628, 622, 615, 606, 596, 588, 579, 571, 560, 552, 547, 541, 538, 532, 526, 521, 510, 498, 486, 471, 455, 441, 426],
  2: [92, 98, 104, 110, 116, 121, 125, 128, 131, 134, 137, 140, 142, 145, 147, 149, 152, 155, 158, 160, 162, 159, 156, 152, 148, 145, 141, 138, 136, 134, null, 133, 135, 138, 141, 145, 149, 153, 157, 161, 165, 168, 171, 168, 163, 158, 152, 147, 142, 137, 133, 130, 127, 124, 121, 118, 116, 114, 112, 110],
  3: [1016.2, 1016.1, 1016.1, 1016.0, 1015.9, 1015.9, 1015.8, 1015.6, 1015.5, 1015.4, 1015.2, 1015.1, 1014.9, 1014.8, 1014.6, 1014.5, 1014.3, 1014.1, 1013.9, 1013.8, 1013.6, 1013.5, 1013.3, 1013.1, 1012.9, 1012.8, 1012.6, 1012.5, 1012.3, 1012.2, null, 1011.9, 1011.8, 1011.6, 1011.5, 1011.4, 1011.2, 1011.1, 1011.0, 1010.9, 1010.8, 1010.6, 1010.5, 1010.4, 1010.3, 1010.2, 1010.1, 1010.0, 1009.9, 1009.8, 1009.7, 1009.6, 1009.5, 1009.5, 1009.4, 1009.3, 1009.2, 1009.2, 1009.1, 1009.0],
};
// Zone limits of a typical walker's heart rate, for the heart rate graph (colours in ZONE_COLOURS above)
const ZONE_LIMITS = [98, 117, 137, 156, 176];

let measureContext = null;
function textWidth(text, size, weight = 400) {
  if (!measureContext) measureContext = document.createElement("canvas").getContext("2d");
  measureContext.font = `${weight} ${size}px ${FONT}`;
  return measureContext.measureText(text).width;
}

// Largest size no bigger than size whose text fits width
function fit(text, size, width, weight = 400) {
  while (size > 6 && textWidth(text, size, weight) > width) size *= 0.94;
  return size;
}

function esc(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function effectiveLayout(catalogue, layoutId, width) {
  // A layout nobody knows is Classic, as on the watch (WalkerLayout.compute)
  let id = catalogue.layouts[layoutId | 0] ? layoutId | 0 : 0;
  // A layout too wide for the screen gives way to its fallback, as on the watch (Catalogue.LAYOUT_FALLBACK)
  while (id > 0 && width < catalogue.layouts[id].minWidth) id = catalogue.layouts[id].fallback ?? id - 1;
  return catalogue.layouts[id];
}

// What a slot shows beside its value (catalogue.show ids: 0 Auto, 1 icon, 2 label, 3 both). The "labels" setting
// holds 2 bits per slot, slot 1 lowest, as on the watch (SettingsManager.show)
export function slotChoice(settings, slot) {
  return ((settings.labels | 0) >>> (2 * (slot - 1))) & 3;
}

export function withSlotChoice(settings, slot, choice) {
  const shift = 2 * (slot - 1);
  return (((settings.labels | 0) & ~(3 << shift)) | ((choice & 3) << shift)) >>> 0;
}

// The first of tries (catalogue.showTries) that leaves the value room, as the watch's WalkerProView.pick: 1 icon,
// 2 label, 3 both, 0 neither. width is the value at its own size and smaller one font size down (about 20%): a try
// marked strict keeps the value's size, any other may drop it to make room.
function pick(tries, strict, width, smaller, room, iconSpace, labelSpace, bothSpace) {
  for (const t of tries) {
    const want = t & 3;
    const space = want === 3 ? bothSpace : want === 1 ? iconSpace : want === 2 ? labelSpace : 0;
    if ((t & strict ? width : smaller) <= room - space) return want;
  }
  return 0;
}

/**
 * options:
 *   catalogue   the catalogue JSON
 *   settings    { layout, top, bottom, progress, progress2, ring, ring2, labels, units, showHrZone, lineIcons,
 *               s1..s13, t6..t9 }
 *   width, height, shape ("round" or "rectangle")
 *   metric      true for km/m
 *   iconBase    URL of the icon folder, ending in /
 *   interactive add hit areas with data-slot and data-target attributes
 *   selected    the target to highlight, e.g. "s3" or "t6"
 *   battery     the battery charge to show on the bottom line, 75 if left out
 *   graph       the graph shown above the bottom line (settings.graph), or 0 for none, as on watches without graphs
 *   shown       an object to fill with what each slot shows beside its value on this screen: { 3: 2, ... } by slot
 *   scaledLabels  whether the watch draws labels below its smallest font (devices.json); by screen width if left out
 *   secondLineColour  the colour of each value's second line (catalogue.shades), the site's own grey if left out
 *   colour      a function from a place ("top", "s3", "t6", "bottom") to the colour chosen for its value, as the watch
 *               shows it, or null for the default (assets/js/colours.js shownColour); every value in its default if left out
 */
export function renderWatch(o) {
  const W = o.width;
  const H = o.height;
  const round = o.shape !== "rectangle";
  const cx = W / 2;
  const r = W / 2;
  const gap = Math.max(4, Math.round(W * 0.035));
  const margin = Math.max(2, Math.round(W * 0.02));
  const cat = o.catalogue;
  const byId = new Map(cat.fields.map((f) => [f.id, f]));
  const st = o.settings;
  const metric = o.metric !== false;
  // What to try beside each slot's value, for its choice and its kind of place (row, large, small, badge)
  const tries = (place, slot) => (cat.showTries ? cat.showTries[place][slotChoice(st, slot)] : []);
  const strict = cat.showStrict ?? 4;
  const shown = o.shown || {};
  const spacing = margin / 2 + 1;
  // Every label is in the watch's smallest font (FONT_XTINY, about 4.6% of the screen and never below 13 pixels), scaled
  // to 75% on watches that can (o.scaledLabels: 360 pixels and wider, Connect IQ 5.1), but no smaller than 15 pixels
  // (Theme.labelFont)
  const xtiny = Math.max(13, W * 0.046);
  const labelSize = (o.scaledLabels ?? W >= 360) ? Math.min(xtiny, Math.max(15, xtiny * 0.75)) : xtiny;
  // An icon beside a large-band label is scaled down to the label's size (WalkerProView.labelIconHeight)
  const labelIcon = Math.round(Math.min(W * (round ? 0.065 : 0.055), labelSize * 1.05));
  const layout = effectiveLayout(cat, st.layout, W);
  const iconSize = Math.round(W * (round ? 0.11 : 0.085));
  const smallIcon = Math.round(W * (round ? 0.065 : 0.055));

  // Edge ring (round screens only): text keeps clear of it, as on the watch (WalkerLayout.ringWidth)
  const progressKey = (id) => (o.catalogue.progress.find((p) => p.id === (id | 0)) || {}).key;
  const ringMeasures = round ? [st.ring, st.ring2].map(progressKey).filter((k) => k && k !== "PROGRESS_NONE") : [];
  const ringWidth = ringMeasures.length ? Math.max(3, Math.round(W * 0.018)) : 0;
  const edgeInset = ringWidth ? ringWidth + Math.max(2, Math.round(W * 0.006)) : 0;
  const halfChord = (y) => {
    if (!round) return W / 2;
    const rr = r - edgeInset;
    const dy = Math.abs(y - r);
    return dy >= rr ? 0 : Math.sqrt(rr * rr - dy * dy);
  };
  const farEdge = (y, cap) => (y < H / 2 ? y - cap / 2 : y + cap / 2);

  const field = (id) => (id ? byId.get(id) : null);
  const value = (f) => (f ? formatValue(f.key, metric) : "");
  const suffix = (f) => (f ? unitSuffix(f.units, metric) : "");
  // What goes in a place this wide, as the watch chooses (WalkerProView.valueFor): text never spills out of its place,
  // so a value too long even for the smallest font is shown coarser, else as "--"
  const valueIn = (f, width) => {
    if (!f) return "";
    return [value(f), shortValue(f.key), "--"].find((s) => s != null && textWidth(s, xtiny) <= width) ?? "";
  };

  const parts = [];
  const hits = [];
  const chosen = (place) => (o.colour ? o.colour(place) : null);
  const tint = (place) => chosen(place) || COLORS.text;
  const text = (x, y, size, str, anchor, color = COLORS.text, weight = 400) =>
    parts.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size.toFixed(1)}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}" dominant-baseline="central">${esc(str)}</text>`);
  const image = (file, x, y, size) =>
    parts.push(`<image href="${o.iconBase}${file}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size}" height="${size}"/>`);
  const hit = (target, x, y, w, h, label) => {
    if (o.interactive) hits.push({ target, x, y, w, h, label });
  };
  // The battery and GPS field, as the watch draws it (WalkerProView.drawStatus): a battery in its charge colour with the
  // charge inside where it fits, and four signal bars close beside it (three lit here), 76 x 22 in all, as tall as the
  // bottom line's battery or less to fit. No icon, label or colour of its own. anchor as text: start, end or middle.
  const isStatus = (f) => f && (f.key === "BATTERY_GPS" || f.key === "BATTERY_GPS_SMALL");
  // The small one keeps a quarter of its room clear and is at most two thirds the size
  const status = (x, yc, anchor, maxWidth, maxHeight, f) => {
    const small = f && f.key === "BATTERY_GPS_SMALL";
    const scale = small ? 0.75 : 1;
    const h = Math.min(W * 0.19 * 0.44 * (small ? 2 / 3 : 1), maxHeight * scale, (maxWidth * scale * 22) / 76);
    if (h < 6) return;
    const w = (h * 76) / 22;
    const left = anchor === "end" ? x - w : anchor === "start" ? x : x - w / 2;
    const level = o.battery ?? 75;
    const fill = level < 10 ? BATTERY.red : level < 20 ? BATTERY.orange : BATTERY.green;
    const body = (h * 46) / 22;
    const top = yc - h / 2;
    parts.push(`<rect x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${body.toFixed(1)}" height="${h.toFixed(1)}" rx="${((h * 7) / 44).toFixed(1)}" fill="${fill}"/>`);
    parts.push(`<rect x="${(left + (h * 44) / 22).toFixed(1)}" y="${(top + (h * 6) / 22).toFixed(1)}" width="${((h * 6) / 22).toFixed(1)}" height="${((h * 10) / 22).toFixed(1)}" rx="1" fill="${fill}"/>`);
    const size = fit("100%", h * 0.86, body * 0.9, 600);
    if (size >= Math.max(h * 0.4, small ? 9 : 0)) text(left + body / 2, yc + 0.5, size, `${Math.round(level)}%`, "middle", textOn(fill), 600);
    const bar = Math.max(2, (h * 4) / 22);
    const step = bar + Math.max(1, h / 11);
    for (let i = 0; i < 4; i++) {
      const bh = (h * (i + 1)) / 4;
      parts.push(`<rect x="${(left + w - bar - (3 - i) * step).toFixed(1)}" y="${(top + h - bh).toFixed(1)}" width="${bar.toFixed(1)}" height="${bh.toFixed(1)}" fill="${i < 3 ? COLORS.text : "#555555"}"/>`);
    }
  };

  // Bands
  const many = layout.bands.length > 4;
  const topShare = many ? 0.11 : TOP_SHARE;
  const bottomShare = many ? 0.115 : BOTTOM_SHARE;
  const body = 1 - topShare - bottomShare;
  // A graph nobody knows is none, as on the watch (SettingsManager.reload)
  const graph = GRAPH_SAMPLES[o.graph | 0] ? o.graph | 0 : 0;
  const layoutBands = graph ? [...layout.bands, { kind: "graph", slots: [] }] : layout.bands;
  const weights = layoutBands.reduce((sum, b) => sum + SHARES[b.kind], 0);
  // With an edge ring, everything is laid out inside it, as on a slightly smaller screen
  const top0 = edgeInset;
  const inner = H - edgeInset * 2;
  let y = top0 + inner * topShare;
  const bands = layoutBands.map((b) => {
    const top = Math.round(y);
    y += (inner * body * SHARES[b.kind]) / weights;
    return { ...b, top, bottom: Math.round(y) };
  });
  const bottomTop = bands[bands.length - 1].bottom;

  // Dividers
  const lines = [Math.round(top0 + inner * topShare), ...bands.map((b) => b.bottom)];
  for (const ly of lines) {
    const half = ringWidth ? halfChord(ly) : W / 2;
    parts.push(`<line x1="${cx - half}" y1="${ly}" x2="${cx + half}" y2="${ly}" stroke="${COLORS.divider}" stroke-width="${Math.max(1, W / 260)}"/>`);
  }
  for (const b of bands) {
    if (b.kind === "row" || b.kind === "small") parts.push(`<line x1="${cx}" y1="${b.top}" x2="${cx}" y2="${b.bottom}" stroke="${COLORS.divider}" stroke-width="${Math.max(1, W / 260)}"/>`);
  }

  // Progress bars along the top of the first small band and the top of the large band
  const ph = Math.max(2, Math.round(H * 0.013));
  const bar = (id, band) => {
    const sample = PROGRESS_SAMPLE[progressKey(id)];
    const stepped = STEPPED_SAMPLE[progressKey(id)];
    if (!band || !(sample || stepped)) return;
    const yTop = band.top - Math.floor(ph / 2);
    let left = Math.round(W * 0.013);
    let right = W - left;
    if (ringWidth) {
      const half = halfChord(yTop);
      left = cx - half;
      right = cx + half;
    }
    if (stepped) {
      // Coloured steps with a pixel of black between them, and a white marker outlined in black
      const [list, marker] = stepped;
      let start = left;
      for (const [end, colour] of list) {
        const x = left + (right - left) * end;
        parts.push(`<rect x="${start}" y="${yTop}" width="${Math.max(0, x - start - (end < 1 ? 1 : 0))}" height="${ph}" fill="${colour}"/>`);
        start = x;
      }
      if (marker !== null) {
        // A white pill twice the bar's height wide, overhanging it, outlined in black (Walker Pro 1.2)
        const o = ph > 4 ? 2 : 1;
        const w = ph * 2;
        const x = Math.min(Math.max(left + Math.floor((right - left) * marker) - w / 2, left), right - w);
        parts.push(`<rect x="${x - o}" y="${yTop - o * 2 - 1}" width="${w + o * 2}" height="${ph + o * 4 + 2}" rx="${w / 2 + o}" fill="#000"/>`);
        parts.push(`<rect x="${x}" y="${yTop - o - 1}" width="${w}" height="${ph + o * 2 + 2}" rx="${w / 2}" fill="#fff"/>`);
      }
      return;
    }
    parts.push(`<rect x="${left}" y="${yTop}" width="${(right - left) * sample[0]}" height="${ph}" fill="${sample[1]}"/>`);
  };
  bar(st.progress, bands.find((b) => b.kind === "small"));
  bar(st.progress2, bands.find((b) => b.kind === "large"));

  // Edge ring: one measure clockwise from the top, or two filling up the left and right halves
  if (ringWidth) {
    const rr = r - ringWidth / 2 - 1;
    const point = (deg) => [cx + rr * Math.cos((deg * Math.PI) / 180), H / 2 - rr * Math.sin((deg * Math.PI) / 180)];
    // Arc from one angle to another (degrees, 0 at 3 o'clock, anticlockwise positive), drawn clockwise or not
    const arc = (from, to, clockwise, color) => {
      const [x0, y0] = point(from);
      const [x1, y1] = point(to);
      const large = Math.abs(to - from) > 180 ? 1 : 0;
      parts.push(`<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${rr} ${rr} 0 ${large} ${clockwise ? 1 : 0} ${x1.toFixed(1)} ${y1.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${ringWidth}"/>`);
    };
    parts.push(`<circle cx="${cx}" cy="${H / 2}" r="${rr}" fill="none" stroke="${RING_TRACK}" stroke-width="${ringWidth}"/>`);
    // A stepped measure: part 0 is the whole ring clockwise from the top, 1 and 2 the left and right halves
    const steppedArc = (key, part) => {
      const [list, marker] = STEPPED_SAMPLE[key];
      const gapDeg = part === 0 ? 0 : 3;
      const span = part === 0 ? 360 : 180 - gapDeg * 2;
      const origin = part === 0 ? 90 : part === 1 ? 270 - gapDeg : 270 + gapDeg;
      const dir = part === 2 ? 1 : -1;
      let from = 0;
      for (const [end, colour] of list) {
        const a = origin + dir * span * from;
        const b = origin + dir * (span * end - (end < 0.999 ? 1 : 0));
        if ((b - a) * dir >= 1) arc(a, b, dir < 0, colour);
        from = end;
      }
      if (marker !== null) {
        const deg = ((origin + dir * span * marker) * Math.PI) / 180;
        // A white tick most of the ring's width wide, overhanging it, outlined in black (Walker Pro 1.2)
        const tick = Math.floor((ringWidth * 3) / 4) + 1;
        const g = ringWidth > 5 ? 2 : 1;
        const [r0, r1] = [rr - ringWidth / 2 - g, rr + ringWidth / 2 + g];
        const line = (from, width, colour) => parts.push(`<line x1="${cx + from * Math.cos(deg)}" y1="${H / 2 - from * Math.sin(deg)}" x2="${cx + r1 * Math.cos(deg)}" y2="${H / 2 - r1 * Math.sin(deg)}" stroke="${colour}" stroke-width="${width}"/>`);
        line(r0 - g, tick + g * 2, "#000");
        line(r0, tick, "#fff");
      }
    };
    if (ringMeasures.length === 1 && STEPPED_SAMPLE[ringMeasures[0]]) {
      steppedArc(ringMeasures[0], 0);
    } else if (ringMeasures.length === 1) {
      const [value, color] = PROGRESS_SAMPLE[ringMeasures[0]];
      arc(90, 90 - 360 * value, true, color);
    } else {
      const gapDeg = 3;
      ringMeasures.forEach((key, i) => {
        if (STEPPED_SAMPLE[key]) return steppedArc(key, i + 1);
        const [value, color] = PROGRESS_SAMPLE[key];
        const sweep = (180 - gapDeg * 2) * value;
        if (i === 0) arc(270 - gapDeg, 270 - gapDeg - sweep, true, color);
        else arc(270 + gapDeg, 270 + gapDeg + sweep, false, color);
      });
      parts.push(`<line x1="${cx}" y1="0" x2="${cx}" y2="${ringWidth + 2}" stroke="#000" stroke-width="2"/>`);
      parts.push(`<line x1="${cx}" y1="${H - ringWidth - 2}" x2="${cx}" y2="${H}" stroke="#000" stroke-width="2"/>`);
    }
  }

  // One line of value + units, with an optional small icon and small label on its outer side, centred or either side
  // of the centre line. Returns what it showed beside the value (0 for nothing). A centred value's icon goes on its
  // left, and the pair is centred together (as the watch's drawInline).
  const inline = (id, x, yc, cap, maxWidth, anchor, tryList = [], colour = COLORS.text) => {
    const f = field(id);
    if (!f) return 0;
    if (isStatus(f)) {
      status(x, yc, anchor, maxWidth, cap * EM_PER_CAP * 1.2, f);
      return 0;
    }
    const str = valueIn(f, maxWidth) + suffix(f);
    let size = cap * EM_PER_CAP;
    const own = fit(str, size, maxWidth);
    const width = textWidth(str, own);
    const icon = iconFile(f);
    const iconSpace = icon ? smallIcon + spacing : Infinity;
    const labelSpace = f.label ? textWidth(f.label, labelSize, 500) + spacing : Infinity;
    const want = pick(tryList, strict, width, width * 0.8, maxWidth, iconSpace, labelSpace, iconSpace + labelSpace);
    const space = (want & 1 ? iconSpace : 0) + (want & 2 ? labelSpace : 0);
    size = fit(str, size, maxWidth - space);
    const w = textWidth(str, size);
    const pair = anchor === "middle" && want & 1 ? iconSpace : 0;
    const left = anchor === "end" ? x - w : anchor === "start" ? x : x - (w - pair) / 2;
    text(left, yc, size, str, "start", colour);
    // Outwards from the value: the icon, then the label
    const out = anchor === "start" ? 1 : -1;
    let edge = out < 0 ? left : left + w;
    if (want & 1) {
      image(icon, out < 0 ? edge - iconSpace : edge + spacing, yc - smallIcon / 2, smallIcon);
      edge += out * iconSpace;
    }
    if (want & 2) text(edge + out * labelSpace, yc, labelSize, f.label, out < 0 ? "start" : "end", COLORS.label, 500);
    return want;
  };

  // The graph: a filled area under a bright line, ending in a dot, spanning the band's lower edge less a margin
  const drawGraph = (b) => {
    const values = GRAPH_SAMPLES[graph];
    if (!values) return;
    const h = b.bottom - b.top;
    const pad = Math.max(2, Math.round(h * 0.12));
    const half = halfChord(b.bottom - pad) - margin;
    const left = cx - half;
    const top = b.top + pad;
    const bottom = b.bottom - pad;
    const known = values.filter((v) => v != null);
    let low = Math.min(...known);
    let high = Math.max(...known);
    const span = graph === 3 ? 3 : 30;
    if (high - low < span) {
      const middle = (high + low) / 2;
      low = middle - span / 2;
      high = middle + span / 2;
    }
    const step = (half * 2 - 1) / (values.length - 1);
    const point = (v, i) => [left + i * step, bottom - ((v - low) * (bottom - top)) / (high - low)];
    // On the watch the pressure line turns orange after a fall of 4 hPa in 3 hours; the preview shows it calm
    const line = graph === 3 ? "#55aaff" : "#00ff00";
    const fill = graph === 1 ? "#005500" : graph === 2 ? "#550000" : "#000055";
    const pen = bottom - top > 60 ? 3 : 2;
    // Each unbroken run of readings is one area and one line
    const runs = [[]];
    values.forEach((v, i) => (v == null ? runs.push([]) : runs[runs.length - 1].push([...point(v, i), v])));
    let last = null;
    for (const run of runs.filter((r) => r.length > 1)) {
      const path = run.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L");
      parts.push(`<path d="M${run[0][0].toFixed(1)} ${bottom} L${path} L${run[run.length - 1][0].toFixed(1)} ${bottom}Z" fill="${fill}"/>`);
      for (let i = 1; i < run.length; i++) {
        const colour = graph === 2 ? ZONE_COLOURS[ZONE_LIMITS.filter((z) => run[i][2] >= z).length] : line;
        parts.push(`<line x1="${run[i - 1][0].toFixed(1)}" y1="${run[i - 1][1].toFixed(1)}" x2="${run[i][0].toFixed(1)}" y2="${run[i][1].toFixed(1)}" stroke="${colour}" stroke-width="${pen}" stroke-linecap="round"/>`);
      }
      last = run[run.length - 1];
    }
    if (last) {
      const colour = graph === 2 ? ZONE_COLOURS[ZONE_LIMITS.filter((z) => last[2] >= z).length] : line;
      parts.push(`<circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="${pen + 1}" fill="${colour}"/>`);
    }
  };

  // Top and bottom lines, each with its field's icon if lineIcons asks for it and there's room
  const lineTries = (line) => ((Number(st.lineIcons) || 0) & (cat.lineIcons ? cat.lineIcons[line] : 0) ? [1] : []);
  const topBand = inner * topShare;
  const topY = top0 + topBand / 2;
  inline(st.top, cx, topY, topBand * 0.42, halfChord(topY - topBand * 0.2) * 2 - margin * 2, "middle", lineTries("top"), tint("top"));
  hit("top", cx - W * 0.22, 0, W * 0.44, topBand, "Top line");

  for (const b of bands) {
    const h = b.bottom - b.top;
    if (b.kind === "row") {
      const yc = (b.top + b.bottom) / 2;
      const cap = h * 0.4;
      const width = halfChord(farEdge(yc, cap)) - (gap + margin) / 2 - gap / 2;
      shown[b.slots[0]] = inline(st[`s${b.slots[0]}`], cx - gap, yc, cap, width, "end", tries("row", b.slots[0]), tint(`s${b.slots[0]}`));
      shown[b.slots[1]] = inline(st[`s${b.slots[1]}`], cx + gap, yc, cap, width, "start", tries("row", b.slots[1]), tint(`s${b.slots[1]}`));
      hit(`s${b.slots[0]}`, cx - width - gap, b.top, width + gap, h);
      hit(`s${b.slots[1]}`, cx, b.top, width + gap, h);
    } else if (b.kind === "large") {
      const labelY = b.top + h * 0.25;
      const valueY = b.top + h * 0.64;
      const badgeY = b.top + h * 0.31;
      const valueCap = h * 0.33;
      const centre = field(st[`s${b.slots[1]}`]);
      // A wide value in the centre (a grid reference, say) mustn't squeeze the outer columns away: the badge takes at
      // most a fifth of the screen (WalkerLayout.computeLarge)
      const badgeText = centre ? valueIn(centre, W / 5) : "";
      // The centre value can be as tall as 0.22 of the band; it sits level with its neighbours, or lower to
      // clear the icon, and shrinks only when the band is too short for both (as on the watch)
      let badgeCap = h * 0.22;
      const badgeValueY = () => Math.max(valueY, badgeY + iconSize * 0.4 + badgeCap * 0.5 + 1);
      while (badgeValueY() + badgeCap * 0.5 > b.bottom - 1 && badgeCap > h * 0.1) badgeCap *= 0.9;
      const badgeTextY = badgeValueY();
      const badgeSize = badgeCap * EM_PER_CAP;
      const badgeHalf = centre ? Math.min(W / 10, Math.max(textWidth(badgeText, badgeSize), iconSize) / 2) : 0;
      const inner = cx - badgeHalf - Math.max(margin, gap / 2);
      const outer = cx - halfChord(farEdge(valueY, valueCap)) + margin / 2;
      const columnX = (outer + inner) / 2;
      const columnWidth = inner - outer;
      // Both outer values share one size
      const outerFields = [field(st[`s${b.slots[0]}`]), field(st[`s${b.slots[2]}`])];
      let size = valueCap * EM_PER_CAP;
      for (const f of outerFields) if (f) size = fit(valueIn(f, columnWidth), size, columnWidth);
      // Labels slide towards the centre to stay on screen, but not into the badge, and are left out if they can't fit
      const labelLeft = cx - halfChord(farEdge(labelY, labelSize / EM_PER_CAP)) + margin / 2;
      const labelRight = cx - margin / 2 - (centre ? W * 0.0625 : 0);
      // The label, its icon, or both (the first of the slot's tries that fits): the icon goes if the pair doesn't fit,
      // and a label too long for the room is left out (as on the watch)
      outerFields.forEach((f, i) => {
        if (!f) return;
        const slot = b.slots[i === 0 ? 0 : 2];
        const x = i === 0 ? columnX : W - columnX;
        if (isStatus(f)) {
          shown[slot] = 0;
          status(x, valueY, "middle", columnWidth, valueCap * EM_PER_CAP * 1.2, f);
          return;
        }
        const room = labelRight - labelLeft;
        const icon = iconFile(f) && labelY - labelIcon / 2 >= b.top && labelY + labelIcon / 2 <= valueY - valueCap * 0.55 ? iconFile(f) : null;
        const iconSpace = icon ? labelIcon + margin / 2 : Infinity;
        const labelWidth = textWidth(f.label, labelSize, 500);
        const want = pick(tries("large", slot), strict, 0, 0, room, iconSpace, labelWidth, iconSpace + labelWidth);
        shown[slot] = want;
        const useIcon = want & 1 && !(want === 3 && iconSpace + labelWidth > room) ? icon : null;
        const iconRoom = useIcon ? iconSpace : 0;
        const width = want & 2 && labelWidth <= room ? labelWidth : 0;
        if (useIcon || width) {
          const total = width ? iconRoom + width : labelIcon;
          let left = Math.min(Math.max(columnX - total / 2, labelLeft), labelRight - total);
          if (i === 1) left = W - left - total;
          if (useIcon) image(useIcon, left, labelY - labelIcon / 2, labelIcon);
          if (width) text(left + iconRoom, labelY, labelSize, f.label, "start", COLORS.label, 500);
        }
        text(x, valueY, size, valueIn(f, columnWidth), "middle", tint(`s${slot}`));
      });
      // The centre badge shows its icon, or its label in the icon's place if that's the choice and it fits the
      // eighth of the screen the outer labels leave it
      const badgeWant = centre && !isStatus(centre) ? pick(tries("badge", b.slots[1]), strict, 0, 0, Math.min(W / 8 - margin, badgeHalf * 2 + margin),
        0, textWidth(centre.label, labelSize, 500), Infinity) : 0;
      if (centre) shown[b.slots[1]] = badgeWant;
      if (isStatus(centre)) {
        status(cx, valueY, "middle", badgeHalf * 2 + margin, valueCap * EM_PER_CAP * 1.2, centre);
      } else if (centre && badgeWant === 2) {
        text(cx, labelY, labelSize, centre.label, "middle", COLORS.label, 500);
        text(cx, valueY, fit(badgeText, badgeSize, badgeHalf * 2 + margin), badgeText, "middle", tint(`s${b.slots[1]}`));
      } else if (centre) {
        if (centre.key === "HEART_RATE") {
          // The watch draws a red heart here, with the zone inside when that option is on
          // Smaller than the field icons, as on the watch (7.5% of the screen, 10.5% with the zone inside)
          const heart = iconSize * (st.showHrZone ? 0.88 : 0.63);
          const s = heart / 24;
          parts.push(`<path transform="translate(${(cx - heart / 2).toFixed(1)} ${(badgeY - heart / 2).toFixed(1)}) scale(${s.toFixed(3)})" d="M12 21.4 10.6 20.1C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.6 11.6z" fill="#e8202a"/>`);
          if (st.showHrZone) text(cx, badgeY - heart * 0.06, heart * 0.5, "3", "middle", "#ffffff", 700);
        } else {
          image(iconFile(centre), cx - iconSize / 2, badgeY - iconSize / 2, iconSize);
        }
        text(cx, badgeTextY, fit(badgeText, badgeSize, badgeHalf * 2 + margin), badgeText, "middle", tint(`s${b.slots[1]}`));
      }
      hit(`s${b.slots[0]}`, outer, b.top, inner - outer, h);
      hit(`s${b.slots[1]}`, inner, b.top, W - inner * 2, h);
      hit(`s${b.slots[2]}`, W - inner, b.top, inner - outer, h);
    } else if (b.kind === "graph") {
      drawGraph(b);
      hit("graph", cx - halfChord(b.bottom) + margin, b.top, (halfChord(b.bottom) - margin) * 2, b.bottom - b.top, "Graph");
    } else {
      const valueY = b.top + h * 0.27;
      const lowerY = b.top + h * 0.7;
      const iconY = b.top + h / 2;
      const edgeY = iconY + (iconY < H / 2 ? -iconSize / 2 : iconSize / 2);
      const iconX = cx - halfChord(edgeY) + margin;
      const narrow = cx - gap - (iconX + iconSize + margin / 2);
      const wide = cx - gap - iconX;
      b.slots.forEach((slot, i) => {
        let f = field(st[`s${slot}`]);
        let second = field(st[`t${slot}`]);
        // As on the watch: a second line that moves up into an empty slot keeps its own chosen colour, else white
        let upperColour = tint(`s${slot}`);
        if (!f) {
          f = second;
          second = null;
          upperColour = chosen(`t${slot}`) || COLORS.text;
        }
        const left = i === 0;
        const x = left ? cx - gap : cx + gap;
        const anchor = left ? "end" : "start";
        hit(`s${slot}`, left ? iconX : cx, b.top, wide + gap, second || st[`t${slot}`] != null ? h * 0.5 : h);
        if (st[`t${slot}`] != null) hit(`t${slot}`, left ? iconX : cx, b.top + h * 0.5, wide + gap, h * 0.5);
        if (!f) return;
        const single = !second;
        const upper = valueIn(f, wide);
        const lower = valueIn(second, wide);
        let size = (single ? h * 0.4 : h * 0.31) * EM_PER_CAP;
        // The values' own size is the one that fits beside the big icon; what goes at the outer edge is the first of
        // the slot's tries that leaves them room
        const longest = textWidth(upper, size) >= textWidth(lower, size) ? upper : lower;
        const own = textWidth(longest, fit(longest, size, narrow));
        const icon = iconFile(f);
        const labelWidth = f.label ? textWidth(f.label, labelSize, 500) : Infinity;
        const iconSpace = icon ? iconSize + margin / 2 : Infinity;
        const labelSpace = labelWidth + margin / 2;
        const bothSpace = icon ? smallIcon + spacing + labelSpace : Infinity;
        // The battery and GPS pair has no icon or label beside it
        const want = isStatus(f) || isStatus(second) ? 0 : pick(tries("small", slot), strict, own, own * 0.8, wide, iconSpace, labelSpace, bothSpace);
        shown[slot] = want;
        const width = wide - (want === 1 ? iconSpace : want === 2 ? labelSpace : want === 3 ? bothSpace : 0);
        let edge = left ? iconX : W - iconX;
        const inward = left ? 1 : -1;
        if (want === 1) image(icon, left ? iconX : W - iconX - iconSize, iconY - iconSize / 2, iconSize);
        if (want === 3) {
          image(icon, left ? edge : edge - smallIcon, iconY - smallIcon / 2, smallIcon);
          edge += inward * (smallIcon + spacing);
        }
        if (want >= 2) text(edge, iconY, labelSize, f.label, left ? "start" : "end", COLORS.label, 500);
        if (isStatus(f)) status(x, single ? iconY : valueY, anchor, width, size * 1.2, f);
        else text(x, single ? iconY : valueY, fit(upper, size, width), upper, anchor, upperColour);
        if (single) return;
        if (isStatus(second)) status(x, lowerY, anchor, width, size * 1.2, second);
        else text(x, lowerY, fit(lower, size, width), lower, anchor, chosen(`t${slot}`) || o.secondLineColour || COLORS.grey);
      });
    }
  }

  // Bottom line: the battery, or a value
  const bottomY = (bottomTop + H - edgeInset) / 2;
  const bottomBand = H - edgeInset - bottomTop;
  if (st.bottom === 65) {
    // As the watch draws it: a battery 19% of the screen wide, coloured by charge, with the percentage inside it
    // in black or white, whichever reads better on that colour
    const level = o.battery ?? 75;
    const fill = level < 10 ? BATTERY.red : level < 20 ? BATTERY.orange : BATTERY.green;
    const bh = Math.min(W * 0.19 * 0.44, bottomBand * 0.8);
    const bw = bh / 0.44;
    const bx = cx - bw / 2;
    parts.push(`<rect x="${bx}" y="${bottomY - bh / 2}" width="${bw * 0.92}" height="${bh}" rx="${bh * 0.16}" fill="${fill}"/>`);
    parts.push(`<rect x="${bx + bw * 0.88}" y="${bottomY - bh * 0.23}" width="${bw * 0.12}" height="${bh * 0.46}" rx="${bh * 0.08}" fill="${fill}"/>`);
    const label = `${Math.round(level)}%`;
    text(bx + bw * 0.46, bottomY + 0.5, fit("100%", bh * 0.86, bw * 0.8, 600), label, "middle", textOn(fill), 600);
  } else {
    inline(st.bottom, cx, bottomY, bottomBand * 0.36, halfChord(bottomY + bottomBand * 0.2) * 2 - margin * 2, "middle", lineTries("bottom"),
      tint("bottom"));
  }
  hit("bottom", cx - W * 0.22, bottomTop, W * 0.44, bottomBand, "Bottom line");

  const clip = round ? `<circle cx="${cx}" cy="${H / 2}" r="${r}"/>` : `<rect width="${W}" height="${H}" rx="${W * 0.06}"/>`;
  const id = `clip${Math.random().toString(36).slice(2, 8)}`;
  const hitMarkup = hits
    .map((h) => `<rect class="hit${o.selected === h.target ? " selected" : ""}" data-target="${h.target}" x="${h.x.toFixed(1)}" y="${h.y.toFixed(1)}" width="${Math.max(0, h.w).toFixed(1)}" height="${Math.max(0, h.h).toFixed(1)}" rx="${W * 0.02}" tabindex="0" role="button" aria-label="${esc(h.label || "")}"/>`)
    .join("");
  return `<svg class="watch-screen" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family='${FONT}' role="${o.interactive ? "group" : "img"}" aria-label="Walker Pro screen preview">
<defs><clipPath id="${id}">${clip}</clipPath></defs>
<g clip-path="url(#${id})"><rect width="${W}" height="${H}" fill="#000"/>${parts.join("")}${hitMarkup}</g></svg>`;
}
