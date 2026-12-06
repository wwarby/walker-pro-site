// The hero watch's case, drawn in vectors around the rendered screen: silicone strap, lugs, a circular-brushed
// titanium bezel, a polished chamfer, five pushers and domed glass. Light comes from the upper left, as from the
// low sun in the hero photo, so highlights are warm there and the lower right falls into shade.
// Coordinates are percent of the case box (viewBox 0 0 100 100); the screen sits inside radius 36.

const LIGHT = [-0.6, -0.8];
const f = (n) => +n.toFixed(2);

// Small seeded random, so the brushing is the same on every visit
function rng(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function polar(r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
}

function arc(r, from, to) {
  const [x1, y1] = polar(r, from);
  const [x2, y2] = polar(r, to);
  return `M${f(x1)} ${f(y1)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${f(x2)} ${f(y2)}`;
}

// One lug, drawn for the top left and mirrored by sign into the other corners
function lug(sx, sy) {
  const p = (x, y) => `${f(50 + sx * (x - 50))} ${f(50 + sy * (y - 50))}`;
  return `M${p(15.5, 26)}C${p(16, 15)} ${p(18.6, 5)} ${p(21.4, 1.9)}Q${p(22.4, 0.7)} ${p(24.2, 0.7)}L${p(28.6, 0.7)}Q${p(30.2, 0.7)} ${p(30.2, 2.4)}L${p(30.2, 22)}Z`;
}

function lugEdge(sx, sy) {
  const p = (x, y) => `${f(50 + sx * (x - 50))} ${f(50 + sy * (y - 50))}`;
  return `M${p(16.4, 15)}C${p(17.6, 9)} ${p(19.4, 4.4)} ${p(21.6, 2.2)}Q${p(22.6, 1.2)} ${p(24.2, 1.2)}L${p(28.4, 1.2)}`;
}

// The chamfered outer face of a lug, which catches the light on the upper left and falls into shade elsewhere
function lugFacet(sx, sy) {
  const p = (x, y) => `${f(50 + sx * (x - 50))} ${f(50 + sy * (y - 50))}`;
  return `M${p(15.5, 26)}C${p(16, 15)} ${p(18.6, 5)} ${p(21.4, 1.9)}Q${p(22.4, 0.7)} ${p(24.2, 0.7)}L${p(28.6, 0.7)}Q${p(30.2, 0.7)} ${p(30.2, 2.4)}L${p(30.2, 3.4)}L${p(25, 3.4)}Q${p(23.6, 3.4)} ${p(22.9, 4.6)}C${p(20.8, 8.4)} ${p(18.8, 16)} ${p(18.3, 26)}Z`;
}

// Moulded ribs across both straps. Past the flat run they're spaced as a band bending away over a radius,
// so they crowd together towards the end, which is what makes the strap read as curving out of sight.
function strapRibs() {
  const FLAT = 11, R = 18.5;
  let out = "";
  for (let s = 3; s < FLAT + (R * Math.PI) / 2 - 1.2; s += 2.1) {
    const along = s <= FLAT ? s : FLAT + R * Math.sin((s - FLAT) / R);
    const tilt = s <= FLAT ? 1 : Math.cos((s - FLAT) / R);
    for (const dir of [-1, 1]) {
      const y = 50 + dir * (50 + along);
      const lip = dir * -Math.max(0.12, 0.5 * tilt);
      out += `<path d="M28.6 ${f(y)}H71.4" stroke="#000" stroke-opacity="${f(0.25 + 0.25 * tilt)}" stroke-width="${f(Math.max(0.18, 0.62 * tilt))}"/>`;
      out += `<path d="M28.6 ${f(y + lip)}H71.4" stroke="#fff" stroke-opacity="${f(0.05 + 0.05 * (1 - tilt))}" stroke-width="${f(Math.max(0.12, 0.3 * tilt))}"/>`;
    }
  }
  return out;
}

function strap(dir) {
  // dir -1: upper strap, 1: lower strap. It narrows a little and ends where it bends away out of sight,
  // as a strap does when the watch lies flat.
  const y = (v) => f(50 + dir * (v - 50));
  return `M28.6 ${y(30)}L28.6 ${y(0)}C28.7 ${y(-10)} 29 ${y(-19)} 29.7 ${y(-25.6)}Q30.3 ${y(-29.6)} 34 ${y(-29.9)}Q50 ${y(-30.7)} 66 ${y(-29.9)}Q69.7 ${y(-29.6)} 70.3 ${y(-25.6)}C71 ${y(-19)} 71.3 ${y(-10)} 71.4 ${y(0)}L71.4 ${y(30)}Z`;
}

function button(angle, start) {
  // Drawn pointing right from the case centre, then turned into place. The shading is flipped on buttons
  // whose local "up" faces away from the light.
  const rad = (angle * Math.PI) / 180;
  const up = [Math.sin(rad), -Math.cos(rad)];
  const lit = up[0] * LIGHT[0] + up[1] * LIGHT[1] >= 0;
  const flip = lit ? "" : " scale(1 -1)";
  const grooves = [-2.8, -1.9, -1, -0.1, 0.8, 1.7, 2.6]
    .map((y) => `<path d="M49.4 ${y}H51.9" stroke="#000" stroke-opacity=".5" stroke-width=".32"/><path d="M49.4 ${f(y + 0.38)}H51.9" stroke="#fff" stroke-opacity=".12" stroke-width=".16"/>`)
    .join("");
  const accent = start
    ? `<rect x="49.7" y="-4.3" width="1.05" height="8.6" fill="var(--accent, #ff8a2a)"/><rect x="49.7" y="-4.3" width="1.05" height="8.6" fill="url(#wc-btn-shade)"/>`
    : "";
  return `<g transform="translate(50 50) rotate(${angle})${flip}">
<rect x="44" y="-5.3" width="5.4" height="10.6" rx="1.2" fill="url(#wc-collar)"/>
<rect x="44" y="-4.3" width="8.7" height="8.6" rx="1.3" fill="url(#wc-btn)"/>
${start ? "" : grooves}${accent}
<rect x="51.6" y="-4.3" width="1.1" height="8.6" rx=".9" fill="url(#wc-btn-cap)"/>
<path d="M49.25 -5.2V5.2" stroke="#000" stroke-opacity=".55" stroke-width=".45"/>
<rect x="44" y="-4.3" width="8.7" height="8.6" rx="1.3" fill="none" stroke="#000" stroke-opacity=".45" stroke-width=".18"/>
</g>`;
}

export function watchCaseBack() {
  const buttons = [
    [212, false], [160, false], [132, false], [-32, true], [32, false],
  ].map(([a, s]) => button(a, s)).join("");
  return `<svg class="case-back" viewBox="0 0 100 100" overflow="visible" aria-hidden="true">
<defs>
  <linearGradient id="wc-strap" gradientUnits="userSpaceOnUse" x1="28.6" x2="71.4">
    <stop offset="0" stop-color="#08090a"/><stop offset=".07" stop-color="#1d1f22"/><stop offset=".11" stop-color="#3a3d41"/>
    <stop offset=".15" stop-color="#202226"/><stop offset=".38" stop-color="#2c2f33"/><stop offset=".62" stop-color="#232528"/>
    <stop offset=".86" stop-color="#18191c"/><stop offset=".9" stop-color="#2a2c30"/><stop offset=".94" stop-color="#121315"/>
    <stop offset="1" stop-color="#050506"/>
  </linearGradient>
  <linearGradient id="wc-strap-away" gradientUnits="userSpaceOnUse" y1="-1" y2="-30.6" x1="0" x2="0">
    <stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".38" stop-color="#000" stop-opacity="0"/>
    <stop offset=".7" stop-color="#ffdcb8" stop-opacity=".07"/><stop offset=".86" stop-color="#ffe4c8" stop-opacity=".13"/>
    <stop offset=".94" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity=".85"/>
  </linearGradient>
  <linearGradient id="wc-lug-shadow"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <radialGradient id="wc-ao" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="60">
    <stop offset=".78" stop-color="#000" stop-opacity=".75"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <filter id="wc-grain" x="0" y="0" width="1" height="1">
    <feTurbulence type="fractalNoise" baseFrequency="2.4" numOctaves="2" seed="7"/>
    <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -1.6 1.05"/>
  </filter>
  <clipPath id="wc-strap-clip"><path d="${strap(-1)}"/><path d="${strap(1)}"/></clipPath>
  <linearGradient id="wc-lug" gradientUnits="userSpaceOnUse" x1="14" y1="4" x2="86" y2="96">
    <stop offset="0" stop-color="#8a9097"/><stop offset=".25" stop-color="#565b61"/><stop offset=".55" stop-color="#3b3f44"/>
    <stop offset="1" stop-color="#1b1d20"/>
  </linearGradient>
  <linearGradient id="wc-case" gradientUnits="userSpaceOnUse" x1="18" y1="8" x2="82" y2="92">
    <stop offset="0" stop-color="#c9c4bc"/><stop offset=".2" stop-color="#6d7279"/><stop offset=".5" stop-color="#3d4146"/>
    <stop offset=".8" stop-color="#25282c"/><stop offset="1" stop-color="#111214"/>
  </linearGradient>
  <linearGradient id="wc-rim" gradientUnits="userSpaceOnUse" x1="20" y1="10" x2="80" y2="90">
    <stop offset="0" stop-color="#fff3e4" stop-opacity=".9"/><stop offset=".35" stop-color="#fff" stop-opacity=".15"/>
    <stop offset=".6" stop-color="#000" stop-opacity=".2"/><stop offset="1" stop-color="#000" stop-opacity=".7"/>
  </linearGradient>
  <linearGradient id="wc-btn" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#26282b"/><stop offset=".14" stop-color="#8f959b"/><stop offset=".3" stop-color="#e2e3e1"/>
    <stop offset=".44" stop-color="#8b9096"/><stop offset=".7" stop-color="#43474c"/><stop offset=".9" stop-color="#1d1f22"/>
    <stop offset="1" stop-color="#0c0d0e"/>
  </linearGradient>
  <linearGradient id="wc-btn-shade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".3" stop-color="#fff" stop-opacity=".35"/>
    <stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".65"/>
  </linearGradient>
  <linearGradient id="wc-btn-cap" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#d6d9dc"/><stop offset=".5" stop-color="#5c6166"/><stop offset="1" stop-color="#151618"/>
  </linearGradient>
  <linearGradient id="wc-collar" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1a1b1d"/><stop offset=".25" stop-color="#6c7177"/><stop offset=".5" stop-color="#3a3d41"/>
    <stop offset="1" stop-color="#0d0e0f"/>
  </linearGradient>
</defs>
<g>
  <path d="${strap(-1)}" fill="url(#wc-strap)"/>
  <path d="${strap(1)}" fill="url(#wc-strap)"/>
  <g clip-path="url(#wc-strap-clip)">
    <rect x="28" y="-32" width="44" height="164" filter="url(#wc-grain)" opacity=".05"/>
    ${strapRibs()}
    <rect x="28" y="-32" width="44" height="30" fill="url(#wc-strap-away)"/>
    <rect x="28" y="-32" width="44" height="30" fill="url(#wc-strap-away)" transform="rotate(180 50 50)"/>
    <circle cx="50" cy="50" r="62" fill="url(#wc-ao)"/>
    <rect x="30" y="-10" width="2.2" height="120" fill="url(#wc-lug-shadow)"/>
    <rect x="67.8" y="-10" width="2.2" height="120" fill="url(#wc-lug-shadow)" transform="rotate(180 68.9 50)"/>
  </g>
</g>
${buttons}
${[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => `<path d="${lug(sx, sy)}" fill="url(#wc-lug)"/>`).join("")}
${[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => {
    const lit = sx > 0 && sy > 0 ? 0.75 : sx > 0 || sy > 0 ? 0.3 : 0.08;
    const facet = sx > 0 && sy > 0 ? "#fff3e4\" fill-opacity=\".38" : sx > 0 || sy > 0 ? "#c9ced3\" fill-opacity=\".16" : "#000\" fill-opacity=\".45";
    return `<path d="${lugFacet(sx, sy)}" fill="${facet}"/><path d="${lugEdge(sx, sy)}" fill="none" stroke="#fff1e0" stroke-opacity="${lit}" stroke-width=".45" stroke-linecap="round"/>`;
  }).join("")}
<circle cx="50" cy="50" r="48" fill="url(#wc-case)"/>
<circle cx="50" cy="50" r="47.75" fill="none" stroke="url(#wc-rim)" stroke-width=".5"/>
<circle cx="50" cy="50" r="47.05" fill="none" stroke="#000" stroke-opacity=".7" stroke-width=".35"/>
</svg>`;
}

export function watchCaseMarks() {
  const rand = rng(20261206);
  // Circular brushing: hundreds of fine concentric lines of random tone across the bezel face
  let brushing = "";
  for (let r = 39.7; r < 46.9; r += 0.05 + rand() * 0.07) {
    const light = rand() > 0.5;
    brushing += `<circle cx="50" cy="50" r="${f(r)}" stroke="${light ? "#fff" : "#000"}" stroke-opacity="${f(0.03 + rand() * 0.07)}"/>`;
  }
  // Engraved minute track: dark cut with a lit lower lip
  let ticks = "";
  for (let i = 0; i < 60; i++) {
    const deg = i * 6;
    if (i % 10 === 0 && i) continue;
    const major = i % 5 === 0;
    const [x1, y1] = polar(major ? 44.2 : 45, deg);
    const [x2, y2] = polar(46.3, deg);
    const w = major ? 0.55 : 0.28;
    ticks += `<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="#111214" stroke-opacity=".85" stroke-width="${w}"/>`;
    ticks += `<path d="M${f(x1)} ${f(y1 + 0.18)}L${f(x2)} ${f(y2 + 0.18)}" stroke="#fff" stroke-opacity=".18" stroke-width="${w * 0.6}"/>`;
  }
  const numerals = [10, 20, 30, 40, 50]
    .map((n) => {
      const deg = n * 6;
      const [x, y] = polar(43.05, deg);
      const rot = deg > 90 && deg < 270 ? deg + 180 : deg;
      const t = (dy, fill, op) => `<text x="${f(x)}" y="${f(y + dy)}" transform="rotate(${rot} ${f(x)} ${f(y)})" fill="${fill}" fill-opacity="${op}" font-size="3.3" font-weight="700" text-anchor="middle" dominant-baseline="central" letter-spacing="-.1">${n}</text>`;
      return t(0.2, "#fff", 0.16) + t(0, "#121315", 0.86);
    })
    .join("");
  const [tx, ty] = polar(45.4, 0);
  const marker = `<path d="M${f(tx - 1.6)} ${f(ty - 1.2)}H${f(tx + 1.6)}L${f(tx)} ${f(ty + 1.7)}Z" fill="#121315" fill-opacity=".9"/>
<path d="M${f(tx - 1.6)} ${f(ty - 1.2)}H${f(tx + 1.6)}" stroke="#fff" stroke-opacity=".25" stroke-width=".2"/>`;
  return `<svg class="case-marks" viewBox="0 0 100 100" aria-hidden="true">
<g fill="none" stroke-width=".05">${brushing}</g>
${ticks}${numerals}${marker}
<circle cx="50" cy="50" r="37.55" fill="#040506"/>
<circle cx="50" cy="50" r="37.3" fill="none" stroke="#2a2e33" stroke-width=".3"/>
<circle cx="50" cy="50" r="36.2" fill="none" stroke="#000" stroke-width=".6"/>
</svg>`;
}

export function watchCaseGlass() {
  return `<svg class="case-glass" viewBox="0 0 100 100" aria-hidden="true">
<defs>
  <clipPath id="wc-glass-clip"><circle cx="50" cy="50" r="37.5"/></clipPath>
  <radialGradient id="wc-recess" cx="50" cy="50" r="37.5" gradientUnits="userSpaceOnUse">
    <stop offset=".86" stop-color="#000" stop-opacity="0"/><stop offset=".97" stop-color="#000" stop-opacity=".45"/>
    <stop offset="1" stop-color="#000" stop-opacity=".75"/>
  </radialGradient>
  <radialGradient id="wc-dome" cx="34" cy="24" r="46" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#fff" stop-opacity=".17"/><stop offset=".45" stop-color="#fff" stop-opacity=".05"/>
    <stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="wc-sheen" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".55" stop-color="#fff" stop-opacity=".02"/>
    <stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="wc-glint" gradientUnits="userSpaceOnUse" x1="14" y1="58" x2="58" y2="14">
    <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".35" stop-color="#fff" stop-opacity=".55"/>
    <stop offset=".6" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="wc-warm" gradientUnits="userSpaceOnUse" x1="88" y1="52" x2="52" y2="88">
    <stop offset="0" stop-color="#ffb46a" stop-opacity="0"/><stop offset=".45" stop-color="#ffb46a" stop-opacity=".4"/>
    <stop offset="1" stop-color="#ffb46a" stop-opacity="0"/>
  </linearGradient>
  <filter id="wc-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".25"/></filter>
</defs>
<g clip-path="url(#wc-glass-clip)">
  <circle cx="50" cy="50" r="37.5" fill="url(#wc-recess)"/>
  <circle cx="50" cy="50" r="37.5" fill="url(#wc-dome)"/>
  <path d="M12 46C20 33 38 18 62 12L60 4 6 4 4 50Z" fill="url(#wc-sheen)"/>
</g>
<path d="${arc(36.6, 232, 338)}" fill="none" stroke="url(#wc-glint)" stroke-width=".55" stroke-linecap="round" filter="url(#wc-soft)"/>
<path d="${arc(36.7, 98, 178)}" fill="none" stroke="url(#wc-warm)" stroke-width=".5" stroke-linecap="round" filter="url(#wc-soft)"/>
</svg>`;
}

// Wraps a .watch element in the case. Idempotent.
export function mountWatchCase(caseElement) {
  if (caseElement.dataset.built) return;
  caseElement.dataset.built = "1";
  const screen = caseElement.querySelector(".watch");
  screen.insertAdjacentHTML("beforebegin", `${watchCaseBack()}<span class="case-bezel"></span><span class="case-chamfer"></span>${watchCaseMarks()}`);
  screen.insertAdjacentHTML("afterend", watchCaseGlass());
}
