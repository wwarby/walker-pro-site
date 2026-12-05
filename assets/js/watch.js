// Draws a Walker Pro screen as SVG, following the watch's own layout rules (source/WalkerLayout.mc): the same
// band shares, the same fallback to a smaller layout on narrow screens, and text shrunk until it fits.

import { formatValue, unitSuffix, iconFile } from "./fields.js";

const TOP_SHARE = 0.128;
const BOTTOM_SHARE = 0.138;
const SHARES = { row: 0.17, large: 0.314, small: 0.25 };
const FONT = '"Roboto Condensed", "Roboto", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
// Font size per pixel of cap height, roughly, for the stack above
const EM_PER_CAP = 1.4;

const COLORS = { text: "#ffffff", grey: "#8a8a8a", divider: "#9a9a9a", progress: "#29d65f", label: "#ffffff" };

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
  let id = Math.min(Math.max(layoutId | 0, 0), catalogue.layouts.length - 1);
  while (id > 0 && width < catalogue.layouts[id].minWidth) id--;
  return catalogue.layouts[id];
}

/**
 * options:
 *   catalogue   the catalogue JSON
 *   settings    { layout, top, bottom, progress, icons, units, showHrZone, s1..s13, t6..t9 }
 *   width, height, shape ("round" or "rectangle")
 *   metric      true for km/m
 *   iconBase    URL of the icon folder, ending in /
 *   interactive add hit areas with data-slot and data-target attributes
 *   selected    the target to highlight, e.g. "s3" or "t6"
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
  const iconMode = st.icons | 0;
  const layout = effectiveLayout(cat, st.layout, W);
  const iconSize = Math.round(W * (round ? 0.11 : 0.085));
  const smallIcon = Math.round(W * (round ? 0.065 : 0.055));

  const halfChord = (y) => {
    if (!round) return W / 2;
    const dy = Math.abs(y - r);
    return dy >= r ? 0 : Math.sqrt(r * r - dy * dy);
  };
  const farEdge = (y, cap) => (y < H / 2 ? y - cap / 2 : y + cap / 2);

  const field = (id) => (id ? byId.get(id) : null);
  const value = (f) => (f ? formatValue(f.key, metric) : "");
  const suffix = (f) => (f ? unitSuffix(f.units, metric) : "");

  const parts = [];
  const hits = [];
  const text = (x, y, size, str, anchor, color = COLORS.text, weight = 400) =>
    parts.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size.toFixed(1)}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}" dominant-baseline="central">${esc(str)}</text>`);
  const image = (file, x, y, size) =>
    parts.push(`<image href="${o.iconBase}${file}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size}" height="${size}"/>`);
  const hit = (target, x, y, w, h, label) => {
    if (o.interactive) hits.push({ target, x, y, w, h, label });
  };

  // Bands
  const many = layout.bands.length > 4;
  const topShare = many ? 0.11 : TOP_SHARE;
  const bottomShare = many ? 0.115 : BOTTOM_SHARE;
  const body = 1 - topShare - bottomShare;
  const weights = layout.bands.reduce((sum, b) => sum + SHARES[b.kind], 0);
  let y = H * topShare;
  const bands = layout.bands.map((b) => {
    const top = Math.round(y);
    y += (H * body * SHARES[b.kind]) / weights;
    return { ...b, top, bottom: Math.round(y) };
  });
  const bottomTop = bands[bands.length - 1].bottom;

  // Dividers
  const lines = [Math.round(H * topShare), ...bands.map((b) => b.bottom)];
  for (const ly of lines) parts.push(`<line x1="0" y1="${ly}" x2="${W}" y2="${ly}" stroke="${COLORS.divider}" stroke-width="${Math.max(1, W / 260)}"/>`);
  for (const b of bands) {
    if (b.kind !== "large") parts.push(`<line x1="${cx}" y1="${b.top}" x2="${cx}" y2="${b.bottom}" stroke="${COLORS.divider}" stroke-width="${Math.max(1, W / 260)}"/>`);
  }

  // Progress bar along the top of the first small band
  const firstSmall = bands.find((b) => b.kind === "small");
  if (firstSmall && (st.progress | 0) === 1) {
    const ph = Math.max(2, Math.round(H * 0.013));
    const inset = Math.round(W * 0.013);
    parts.push(`<rect x="${inset}" y="${firstSmall.top - ph / 2}" width="${(W - inset * 2) * 0.75}" height="${ph}" fill="${COLORS.progress}"/>`);
  }

  // One line of value + units, with an optional small icon, centred or either side of the centre line
  const inline = (id, x, yc, cap, maxWidth, anchor, allowIcon) => {
    const f = field(id);
    if (!f) return;
    const str = value(f) + suffix(f);
    let size = cap * EM_PER_CAP;
    let icon = allowIcon && iconMode !== 3 && f.key !== "CLOCK" ? iconFile(f) : null;
    let iconSpace = icon ? smallIcon + margin / 2 : 0;
    if (icon && iconMode !== 2 && textWidth(str, size) > maxWidth - iconSpace) {
      icon = null;
      iconSpace = 0;
    }
    size = fit(str, size, maxWidth - iconSpace);
    const w = textWidth(str, size);
    const left = anchor === "end" ? x - w - iconSpace : anchor === "start" ? x : x - (w + iconSpace) / 2;
    if (icon) image(icon, left, yc - smallIcon / 2, smallIcon);
    text(left + iconSpace, yc, size, str, "start");
  };

  // Top and bottom lines
  const topBand = H * topShare;
  const topY = topBand / 2;
  inline(st.top, cx, topY, topBand * 0.42, halfChord(topY - topBand * 0.2) * 2 - margin * 2, "middle", false);
  hit("top", cx - W * 0.22, 0, W * 0.44, topBand, "Top line");

  for (const b of bands) {
    const h = b.bottom - b.top;
    if (b.kind === "row") {
      const yc = (b.top + b.bottom) / 2;
      const cap = h * 0.4;
      const width = halfChord(farEdge(yc, cap)) - (gap + margin) / 2 - gap / 2;
      inline(st[`s${b.slots[0]}`], cx - gap, yc, cap, width, "end", iconMode !== 0);
      inline(st[`s${b.slots[1]}`], cx + gap, yc, cap, width, "start", iconMode !== 0);
      hit(`s${b.slots[0]}`, cx - width - gap, b.top, width + gap, h);
      hit(`s${b.slots[1]}`, cx, b.top, width + gap, h);
    } else if (b.kind === "large") {
      const labelY = b.top + h * 0.25;
      const valueY = b.top + h * 0.64;
      const badgeY = b.top + h * 0.31;
      const valueCap = h * 0.33;
      const labelCap = h * 0.13;
      const centre = field(st[`s${b.slots[1]}`]);
      const badgeText = centre ? value(centre) : "";
      const badgeSize = h * 0.16 * EM_PER_CAP;
      const badgeHalf = centre ? Math.max(textWidth(badgeText, badgeSize), iconSize) / 2 : 0;
      const inner = cx - badgeHalf - Math.max(margin, gap / 2);
      const outer = cx - halfChord(farEdge(valueY, valueCap)) + margin / 2;
      const columnX = (outer + inner) / 2;
      const columnWidth = inner - outer;
      // Both outer values share one size
      const outerFields = [field(st[`s${b.slots[0]}`]), field(st[`s${b.slots[2]}`])];
      let size = valueCap * EM_PER_CAP;
      for (const f of outerFields) if (f) size = fit(value(f), size, columnWidth);
      let labelSize = labelCap * EM_PER_CAP;
      for (const f of outerFields) if (f) labelSize = fit(f.label, labelSize, (cx - columnX) * 2 - margin * 2, 500);
      outerFields.forEach((f, i) => {
        if (!f) return;
        const x = i === 0 ? columnX : W - columnX;
        text(x, labelY, labelSize, f.label, "middle", COLORS.label, 500);
        text(x, valueY, size, value(f), "middle");
      });
      if (centre) {
        if (centre.key === "HEART_RATE") {
          // The watch draws a red heart here, with the zone inside when that option is on
          const s = iconSize / 24;
          parts.push(`<path transform="translate(${(cx - iconSize / 2).toFixed(1)} ${(badgeY - iconSize / 2).toFixed(1)}) scale(${s.toFixed(3)})" d="M12 21.4 10.6 20.1C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.6 11.6z" fill="#e8202a"/>`);
          if (st.showHrZone) text(cx, badgeY - iconSize * 0.06, iconSize * 0.5, "3", "middle", "#ffffff", 700);
        } else {
          image(iconFile(centre), cx - iconSize / 2, badgeY - iconSize / 2, iconSize);
        }
        text(cx, valueY, fit(badgeText, badgeSize, badgeHalf * 2 + margin), badgeText, "middle");
      }
      hit(`s${b.slots[0]}`, outer, b.top, inner - outer, h);
      hit(`s${b.slots[1]}`, inner, b.top, W - inner * 2, h);
      hit(`s${b.slots[2]}`, W - inner, b.top, inner - outer, h);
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
        if (!f) {
          f = second;
          second = null;
        }
        const left = i === 0;
        const x = left ? cx - gap : cx + gap;
        const anchor = left ? "end" : "start";
        hit(`s${slot}`, left ? iconX : cx, b.top, wide + gap, second || st[`t${slot}`] != null ? h * 0.5 : h);
        if (st[`t${slot}`] != null) hit(`t${slot}`, left ? iconX : cx, b.top + h * 0.5, wide + gap, h * 0.5);
        if (!f) return;
        const single = !second;
        const upper = value(f);
        const lower = second ? value(second) : "";
        let size = (single ? h * 0.4 : h * 0.31) * EM_PER_CAP;
        let width = narrow;
        let icon = iconMode !== 3 ? iconFile(f) : null;
        if (icon && iconMode === 1 && (textWidth(upper, size) > narrow || textWidth(lower, size) > narrow)) icon = null;
        if (!icon) width = wide;
        if (icon) image(icon, left ? iconX : W - iconX - iconSize, iconY - iconSize / 2, iconSize);
        if (single) {
          text(x, iconY, fit(upper, size, width), upper, anchor);
        } else {
          text(x, valueY, fit(upper, size, width), upper, anchor);
          text(x, lowerY, fit(lower, size, width), lower, anchor, COLORS.grey);
        }
      });
    }
  }

  // Bottom line: the battery, or a value
  const bottomY = (bottomTop + H) / 2;
  const bottomBand = H - bottomTop;
  if (st.bottom === 65) {
    const bw = W * 0.13;
    const bh = bottomBand * 0.42;
    const bx = cx - bw / 2;
    parts.push(`<rect x="${bx}" y="${bottomY - bh / 2}" width="${bw * 0.93}" height="${bh}" rx="${bh * 0.18}" fill="#2fbf4a"/>`);
    parts.push(`<rect x="${bx + bw * 0.93}" y="${bottomY - bh * 0.22}" width="${bw * 0.07}" height="${bh * 0.44}" rx="1" fill="#2fbf4a"/>`);
    text(bx + bw * 0.46, bottomY + 0.5, bh * 0.72, "75%", "middle", "#ffffff", 500);
  } else {
    inline(st.bottom, cx, bottomY, bottomBand * 0.36, halfChord(bottomY + bottomBand * 0.2) * 2 - margin * 2, "middle", false);
  }
  hit("bottom", cx - W * 0.22, bottomTop, W * 0.44, bottomBand, "Bottom line");

  const clip = round ? `<circle cx="${cx}" cy="${H / 2}" r="${r}"/>` : `<rect width="${W}" height="${H}" rx="${W * 0.06}"/>`;
  const id = `clip${Math.random().toString(36).slice(2, 8)}`;
  const hitMarkup = hits
    .map((h) => `<rect class="hit${o.selected === h.target ? " selected" : ""}" data-target="${h.target}" x="${h.x.toFixed(1)}" y="${h.y.toFixed(1)}" width="${Math.max(0, h.w).toFixed(1)}" height="${Math.max(0, h.h).toFixed(1)}" rx="${W * 0.02}" tabindex="0" role="button" aria-label="${esc(h.label || "")}"/>`)
    .join("");
  return `<svg class="watch-screen" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family='${FONT}' role="img" aria-label="Walker Pro screen preview">
<defs><clipPath id="${id}">${clip}</clipPath></defs>
<g clip-path="url(#${id})"><rect width="${W}" height="${H}" fill="#000"/>${parts.join("")}${hitMarkup}</g></svg>`;
}
