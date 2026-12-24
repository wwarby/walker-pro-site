import { loadCatalogue, loadDevices, loadOrSay, pageReady, defaultSettings, iconBase, ready } from "./common.js";
import { renderWatch, effectiveLayout, slotChoice, withSlotChoice } from "./watch.js";
import { formatValue, iconFile } from "./fields.js";
import { encode, decode, anonymousCode, usable } from "./setupcode.js";
import { codeLink, qrSvg } from "./handoff.js";
import { logUse } from "./usage.js";
import { recall, remember } from "./storage.js";
import { t, fieldName, groupName, catalogueName, number } from "./i18n.js";
import { coloursOn, drawnColours, secondLineShade, WHITE, PALETTE, colourProperty, shownColour, setPlaceColour, normaliseColours, snap, hsvToHex, hexToHsv, paletteGrid } from "./colours.js";

const [catalogue, devices] = await loadOrSay(loadCatalogue(), loadDevices(), ready);
const fieldsById = new Map(catalogue.fields.map((f) => [f.id, f]));
const DEVICE_KEY = "walkerpro.device";
const STATE_KEY = "walkerpro.settings";

const $ = (selector) => document.querySelector(selector);

// Places on the screen, for the slot list and the picker's title
const PLACES = {
  top: t("place.top", "Top line"), bottom: t("place.bottom", "Bottom line"),
  s1: t("place.s1", "Top row, left"), s2: t("place.s2", "Top row, right"),
  s10: t("place.s10", "Second row, left"), s11: t("place.s11", "Second row, right"),
  s3: t("place.s3", "Middle, left"), s4: t("place.s4", "Middle, centre"), s5: t("place.s5", "Middle, right"),
  s6: t("place.s6", "Lower row, left"), t6: t("place.t6", "Lower row, left, 2nd line"),
  s7: t("place.s7", "Lower row, right"), t7: t("place.t7", "Lower row, right, 2nd line"),
  s8: t("place.s8", "Second lower row, left"), t8: t("place.t8", "Second lower row, left, 2nd line"),
  s9: t("place.s9", "Second lower row, right"), t9: t("place.t9", "Second lower row, right, 2nd line"),
  s12: t("place.s12", "Bottom row, left"), s13: t("place.s13", "Bottom row, right"),
};
const NOTHING = t("setup.nothing", "Nothing");

let settings = defaultSettings(catalogue);
let device = null;
let selected = null;

// ---------- Start-up: code from the link, then the last session, then Walker's defaults ----------

const fromLink = new URLSearchParams(location.search).get("code");
const linked = fromLink ? decode(fromLink, catalogue.setupKeys) : null;
if (linked) {
  settings = { ...settings, ...linked };
  // The link's code is used once: from here on the saved state is the screen, so a reload, bookmark or restored tab
  // keeps later edits instead of going back to the link's code
  const address = new URL(location.href);
  address.searchParams.delete("code");
  history.replaceState(history.state, "", address);
} else {
  try {
    const saved = JSON.parse(recall(STATE_KEY) || "null");
    if (saved) settings = { ...settings, ...usable(saved, catalogue.setupKeys) };
  } catch {
    // Ignore a corrupt saved state
  }
}
normaliseColours(settings, catalogue.colours.places);

// ---------- Watch list ----------

const deviceSelect = $("#device");
const sizeGroups = new Map();
for (const d of devices) {
  const key = d.shape === "rectangle" ? t("setup.rectangular", "Rectangular screens") : t("setup.round", "Round, {pixels} pixels", { pixels: d.width });
  if (!sizeGroups.has(key)) sizeGroups.set(key, []);
  sizeGroups.get(key).push(d);
}
const sortedGroups = [...sizeGroups].sort((a, b) => b[1][0].width - a[1][0].width);
deviceSelect.innerHTML = sortedGroups
  .map(([label, list]) => `<optgroup label="${label}">${list.map((d) => `<option value="${d.id}">${d.name}</option>`).join("")}</optgroup>`)
  .join("");
device = devices.find((d) => d.id === recall(DEVICE_KEY)) || devices.find((d) => d.id === "fenix7") || devices[0];
deviceSelect.value = device.id;
deviceSelect.addEventListener("change", () => {
  device = devices.find((d) => d.id === deviceSelect.value);
  remember(DEVICE_KEY, device.id);
  syncBars();
  syncExtras();
  render();
});

// ---------- Options ----------

// Settings the watch app has only in its private beta so far. The site offers them only with ?beta in the address
// until that watch release is live on the store: a code made with them would mean nothing to the watch people have.
// Once it is, drop the setting from here and show it to everyone. (Codes always carry them, at their absent value:
// older watches skip settings they don't know.)
// Beta now: nothing. (Walker Pro 1.1 brought the colour of every value, the picker's Colour tab, which also covers
// the second lines' shade of grey: secondLineShade, each second line's default colour. Walker Pro 1.3 brought lineIcons,
// the icon beside the top and bottom lines' values. Walker Pro 1.4 brought the battery and GPS field, BATTERY_GPS, and
// 1.5 its small version, BATTERY_GPS_SMALL.)
const BETA = new URLSearchParams(location.search).has("beta");
// Fields only the watch's next release draws: offered with ?beta only. A code that already holds one still shows it.
const BETA_FIELDS = new Set([]);
const shadeColour = () => secondLineShade(settings, catalogue.shades);

for (const id of ["units", "paceAveraging", "hrAveraging", "showHrZone", "lineIcons"]) {
  const el = $(`#${id}`);
  el.value = String(id === "showHrZone" ? (settings.showHrZone ? 1 : 0) : settings[id]);
  el.addEventListener("change", () => {
    settings[id] = id === "showHrZone" ? el.value === "1" : Number(el.value);
    render();
  });
}

// ---------- Graph and interval walking ----------

// Graph choices are drawn as small watches, like the layouts. A watch with too little memory for graphs still
// shows what each one looks like, marked as not on this watch.
const GRAPH_NOTES = {
  0: t("setup.justNumbers", "Just the numbers"),
  1: t("setup.graphNote1", "Climbs and descents"),
  2: t("setup.graphNote2", "Coloured by zone"),
  3: t("setup.graphNote3", "Weather on its way"),
};
const GRAPH_NAMES = {
  0: t("setup.noGraph", "No graph"),
  1: t("setup.graphName1", "Elevation profile"),
  2: t("setup.graphName2", "Heart rate"),
  3: t("setup.graphName3", "Sea level pressure"),
};
const graphCount = devices.filter((d) => d.premium).length;

function renderGraphs() {
  $("#graphs").innerHTML = catalogue.graphs
    .map((g) => {
      const svg = renderWatch({
        catalogue, width: device.width, height: device.height, shape: device.shape, scaledLabels: device.scaledLabels, metric: metric(), iconBase,
        settings, graph: g.id,
      });
      const name = GRAPH_NAMES[g.id] ?? catalogueName("graph", g);
      const off = g.id && !device.premium;
      return `<button type="button" class="layout-option${off ? " unavailable" : ""}" data-graph="${g.id}" aria-pressed="${(settings.graph | 0) === g.id}"${off ? " disabled" : ""}>
        ${svg}<span class="name">${esc(name)}</span><span class="note">${off ? t("setup.notOnWatch", "Not on this watch") : GRAPH_NOTES[g.id] || ""}</span></button>`;
    })
    .join("");
}
$("#graphs").addEventListener("click", (event) => {
  const option = event.target.closest("[data-graph]");
  if (!option || option.disabled) return;
  settings.graph = Number(option.dataset.graph);
  render();
});

const INTERVAL_NAMES = {
  intervalRounds: t("interval.intervalRounds", "Rounds (0 is off)"),
  intervalBrisk: t("interval.intervalBrisk", "Brisk minutes"),
  intervalEasy: t("interval.intervalEasy", "Easy minutes"),
};
$("#intervals").innerHTML = catalogue.intervals
  .map(
    (i) => `<div class="field-row"><label for="interval-${i.property}">${esc(INTERVAL_NAMES[i.property] ?? sentence(i.name.replace(/^Interval walking: /, "")))}</label>
      <input type="number" id="interval-${i.property}" min="${i.property === "intervalRounds" ? 0 : 1}" max="${i.max}" step="1" inputmode="numeric"></div>`,
  )
  .join("");

for (const item of catalogue.intervals) {
  $(`#interval-${item.property}`).addEventListener("input", (e) => {
    const value = Math.round(Number(e.target.value));
    const low = item.property === "intervalRounds" ? 0 : 1;
    settings[item.property] = e.target.value !== "" && value >= low && value <= item.max ? value : item.default;
    render();
  });
}

// Shows the graph and interval settings, and says when the chosen watch can't use them
function syncExtras() {
  $("#graph-note").textContent = device.premium
    ? t("setup.graphNote", "The graph shows your whole walk so far, just above the bottom line. Tap it on the watch to change it.")
    : t(
      "setup.graphNoMemory",
      "{watch} doesn't give data fields enough memory for graphs. {count} of the {total} watches can show one, including fēnix 7, epix 2, Forerunner 165, 170, 255, 265, 570, 955 and 965, Venu 2 and later, and vívoactive 5 and 6.",
      { watch: device.name, count: graphCount, total: devices.length },
    );
  for (const item of catalogue.intervals) $(`#interval-${item.property}`).value = String(settings[item.property] ?? item.default);
  $("#intervals-note").hidden = !!device.workout;
}

// ---------- Progress bars ----------

// Goal units for each measure; measures without a goal box use the watch's goal or a share of a maximum
const UNIT = {
  steps: t("unit.steps", "steps"),
  distance: t("unit.distance", "km or mi"),
  minutes: t("unit.minutes", "minutes"),
  height: t("unit.height", "m or ft"),
  kcal: "kcal",
  floors: t("unit.floors", "floors"),
};
const GOAL_UNITS = {
  PROGRESS_STEPS: UNIT.steps,
  PROGRESS_DISTANCE: UNIT.distance,
  PROGRESS_TIME: UNIT.minutes,
  PROGRESS_ASCENT: UNIT.height,
  PROGRESS_CALORIES: UNIT.kcal,
  PROGRESS_CALORIES_TODAY: UNIT.kcal,
  PROGRESS_INTENSITY_WEEK: UNIT.minutes,
  PROGRESS_FLOORS: UNIT.floors,
  PROGRESS_LAP_DISTANCE: UNIT.distance,
  PROGRESS_LAP_TIME: UNIT.minutes,
};
const measureById = new Map(catalogue.progress.map((p) => [p.id, p]));
const measureOptions = catalogue.progress.map((p) => `<option value="${p.id}">${esc(catalogueName("progress", p))}</option>`).join("");

// "brisk minutes" -> "Brisk minutes"
function sentence(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function esc(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

$("#bars").innerHTML = catalogue.progressBars
  .map(
    (b) => `<div class="bar-block" data-bar="${b.property}">
      <div class="field-row"><label for="bar-${b.property}">${esc(catalogueName("bar", b))}</label>
        <select id="bar-${b.property}">${measureOptions}</select></div>
      <div class="field-row goal-row"><label for="goal-${b.property}">${esc(t("setup.goal", "Goal"))} <span class="unit"></span></label>
        <input type="number" id="goal-${b.property}" min="0" max="${catalogue.goalMax}" step="any" inputmode="decimal"></div>
    </div>`,
  )
  .join("");

// Ready-made looks for the bars, drawn on the chosen watch. Rings only show on round screens.
const LOOKS = [
  { name: t("look.oneBar", "One bar"), note: t("look.oneBarNote", "Steps towards your goal"), set: { progress: 1, progress2: 0, ring: 0, ring2: 0 } },
  { name: t("look.zones", "Heart rate zones"), note: t("look.zonesNote", "Your zone, and time in each"), set: { progress: 15, progress2: 16, ring: 0, ring2: 0 } },
  { name: t("look.twoBars", "Two bars"), note: t("look.twoBarsNote", "Steps and distance"), set: { progress: 1, progress2: 3, ring: 0, ring2: 0 } },
  { name: t("look.ring", "Edge ring"), note: t("look.ringNote", "Steps around the edge"), round: true, set: { progress: 0, progress2: 0, ring: 1, ring2: 0 } },
  { name: t("look.twoRings", "Two rings"), note: t("look.twoRingsNote", "Steps and heart rate zones"), round: true, set: { progress: 0, progress2: 0, ring: 1, ring2: 15 } },
  { name: t("look.none", "No bars"), note: t("setup.justNumbers", "Just the numbers"), set: { progress: 0, progress2: 0, ring: 0, ring2: 0 } },
];

function renderLooks() {
  const round = device.shape !== "rectangle";
  $("#looks").innerHTML = LOOKS.map((look, i) => {
    if (look.round && !round) return "";
    const svg = renderWatch({
      catalogue, width: device.width, height: device.height, shape: device.shape, scaledLabels: device.scaledLabels, metric: metric(), iconBase,
      settings: { ...settings, ...look.set }, graph: device.premium ? settings.graph : 0,
    });
    const on = Object.entries(look.set).every(([k, v]) => (settings[k] | 0) === v || (k.startsWith("ring") && !round && v === 0));
    return `<button type="button" class="layout-option" data-look="${i}" aria-pressed="${on}">
      ${svg}<span class="name">${esc(look.name)}</span><span class="note">${esc(look.note)}</span></button>`;
  }).join("");
}
$("#looks").addEventListener("click", (event) => {
  const option = event.target.closest("[data-look]");
  if (!option) return;
  for (const [key, value] of Object.entries(LOOKS[Number(option.dataset.look)].set)) {
    if (settings[key] !== value) settings[`${key}Goal`] = 0;
    settings[key] = value;
  }
  syncBars();
  render();
});

// Shows each bar's measure and goal, and only the goal boxes that apply
function syncBars() {
  const round = device.shape !== "rectangle";
  for (const b of catalogue.progressBars) {
    const block = document.querySelector(`[data-bar="${b.property}"]`);
    const ring = b.property.startsWith("ring");
    block.hidden = ring && !round;
    const measure = measureById.get(settings[b.property] | 0) || measureById.get(0);
    $(`#bar-${b.property}`).value = String(measure.id);
    const goalRow = block.querySelector(".goal-row");
    const input = $(`#goal-${b.property}`);
    const unit = GOAL_UNITS[measure.key];
    goalRow.hidden = !unit;
    input.placeholder = measure.defaultGoal == null ? t("setup.watchGoal", "Your watch's goal") : t("setup.usual", "Usual: {value}", { value: number(measure.defaultGoal) });
    input.value = settings[b.goal] ? String(settings[b.goal]) : "";
    block.querySelector(".unit").textContent = unit ? `(${unit})` : "";
  }
  $("#ring-note").hidden = round;
}

for (const b of catalogue.progressBars) {
  $(`#bar-${b.property}`).addEventListener("change", (e) => {
    settings[b.property] = Number(e.target.value);
    settings[b.goal] = 0;
    syncBars();
    render();
  });
  $(`#goal-${b.property}`).addEventListener("input", (e) => {
    const value = Number(e.target.value);
    settings[b.goal] = Number.isFinite(value) && value > 0 ? Math.min(value, catalogue.goalMax) : 0;
    render();
  });
}

// ---------- Targets ----------

$("#targets").innerHTML = catalogue.targets
  .map(
    (g) => `<div class="field-row"><label for="target-${g.property}">${esc(catalogueName("target", g))}</label>
      <input type="number" id="target-${g.property}" step="any" inputmode="decimal"
        ${g.type === "coordinate" ? `min="-${g.max}" max="${g.max}" placeholder="${esc(t("setup.example", "e.g. {value}", { value: g.property === "waypointLon" ? "-1.47362" : "53.38123" }))}"` : `min="0" max="${g.max}"`}></div>`,
  )
  .join("");

function syncTargets() {
  for (const item of catalogue.targets) {
    const value = settings[item.property];
    $(`#target-${item.property}`).value = value ? String(value) : "";
  }
}

for (const item of catalogue.targets) {
  $(`#target-${item.property}`).addEventListener("input", (e) => {
    const value = Number(e.target.value);
    // The catalogue's limits (walker-pro catalogue.py TARGET_MAX) keep the longest code within what every watch takes
    const ok = e.target.value !== "" && Number.isFinite(value) && Math.abs(value) <= item.max && (item.type === "coordinate" || value >= 0);
    settings[item.property] = ok ? (item.type === "number" ? Math.round(value) : value) : item.default;
    render();
  });
}

// ---------- Field picker ----------

const picker = $("#picker");
const search = $("#picker-search");

function metric() {
  return settings.units === 2 ? false : settings.units === 1 ? true : !/^en-US$/i.test(navigator.language);
}

function fieldOption(f, current) {
  const sample = f ? formatValue(f.key, metric()) : "";
  return `<button type="button" class="option${current ? " current" : ""}" data-id="${f ? f.id : 0}">
    ${f ? `<img src="${iconBase}${iconFile(f)}" alt="" width="24" height="24">` : `<span style="width:24px"></span>`}
    <span>${f ? esc(fieldName(f)) : NOTHING}</span><span class="sample">${sample}</span></button>`;
}

function fillPicker(filter = "") {
  const current = settings[selected] ?? 0;
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (f) => words.every((w) => `${fieldName(f)} ${groupName(f.group)} ${f.name} ${f.label} ${f.group}`.toLowerCase().includes(w));
  const groups = new Map();
  for (const f of catalogue.fields) {
    if (!matches(f) || (!BETA && BETA_FIELDS.has(f.key) && f.id !== current)) continue;
    if (!groups.has(f.group)) groups.set(f.group, []);
    groups.get(f.group).push(f);
  }
  const none = !words.length && selected !== "top" ? `<div class="options" style="margin-top:12px">${fieldOption(null, current === 0)}</div>` : "";
  $("#picker-groups").innerHTML = none + [...groups]
    .map(([group, list]) => `<h3>${esc(groupName(group))}</h3><div class="options">${list.map((f) => fieldOption(f, f.id === current)).join("")}</div>`)
    .join("") || `<p class="muted">${esc(t("setup.noMatch", "No fields match."))}</p>`;
}

// The positions on the current screen, top to bottom, for the picker's previous and next buttons
function currentTargets() {
  return slotTargets(effectiveLayout(catalogue, settings.layout, device.width));
}

// Shows which position the picker is choosing for: its name and its place in the list. The watch itself
// stays in view beside or above the picker, with that position highlighted.
function showPickerPlace() {
  const targets = currentTargets();
  $("#picker-title").textContent = PLACES[selected] || t("setup.chooseField", "Choose a field");
  $("#picker-count").textContent = t("setup.position", "Position {n} of {total}", { n: targets.indexOf(selected) + 1, total: targets.length });
}

// The picker never covers the watch. On wide screens it fills the settings panel on the right; on phones it
// rises from the bottom of the screen up to the pinned watch, or on a phone on its side fills the half beside it.
const wide = matchMedia("(min-width: 900px) and (min-height: 501px)");
const sideways = matchMedia("(min-width: 560px) and (max-height: 500px)");
const PICKER_ROOM = 420;
// The part of the screen above the phone's keyboard, which covers the page without making it any shorter
function inView() {
  const view = window.visualViewport;
  return view && view.scale === 1 ? { top: view.offsetTop, bottom: view.offsetTop + view.height } : { top: 0, bottom: innerHeight };
}
function placePicker() {
  if (!picker.open) return;
  const s = picker.style;
  if (wide.matches) {
    const r = $(".panels").getBoundingClientRect();
    const top = Math.max(r.top, $(".site-header").getBoundingClientRect().bottom) + 12;
    const bottom = Math.min(r.bottom, innerHeight) - 12;
    Object.assign(s, { top: `${top}px`, left: `${r.left}px`, width: `${r.width - 6}px`, height: `${bottom - top}px` });
  } else if (sideways.matches) {
    const r = $(".panels").getBoundingClientRect();
    const left = document.documentElement.dir === "rtl" ? 0 : r.left - 8;
    const right = document.documentElement.dir === "rtl" ? r.right + 8 : document.documentElement.clientWidth;
    const seen = inView();
    // With the keyboard up there's only room for the search box and what it finds
    picker.classList.toggle("tight", seen.bottom - seen.top < 260);
    Object.assign(s, { top: `${seen.top}px`, left: `${left}px`, width: `${right - left}px`, height: `${seen.bottom - seen.top}px` });
  } else {
    const seen = inView();
    let top = $(".composer .preview").getBoundingClientRect().bottom - 6;
    if (seen.bottom - top < innerHeight * 0.45) top = innerHeight * 0.3;
    // Always room to see a few fields, over the watch if it comes to that
    if (seen.bottom - top < PICKER_ROOM) top = seen.bottom - PICKER_ROOM;
    top = Math.max(top, seen.top);
    Object.assign(s, { top: `${Math.round(top)}px`, left: "0px", width: "100%", height: `${Math.round(seen.bottom - top)}px` });
  }
}
for (const shape of [wide, sideways]) shape.addEventListener("change", placePicker);
for (const move of ["resize", "scroll"]) window.visualViewport?.addEventListener(move, placePicker);

function choose(target, keepSearch = false) {
  selected = target;
  if (!keepSearch) search.value = "";
  showPickerPlace();
  fillPicker(search.value);
  render();
  // On to another place: stay on the tab, unless that place has nothing to colour
  showTab(tab);
  const current = picker.querySelector(".option.current");
  if (current) current.scrollIntoView({ block: "center" });
  else $("#picker-groups").scrollTop = 0;
}

// The graph on the watch isn't a field: tapping it brings up the graph choices instead
function showGraphs(smooth = true) {
  if (picker.open) closePicker();
  // On phones the watch stays pinned at the top of the screen: stop just below it
  const pinned = wide.matches || sideways.matches ? 0 : $(".composer .preview").getBoundingClientRect().height;
  $("#graph-title").style.scrollMarginTop = `${pinned + 12}px`;
  $("#graph-title").scrollIntoView({ block: "start", behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  const current = $("#graphs [aria-pressed=true]") || $("#graphs button:not([disabled])");
  if (current) current.focus({ preventScroll: true });
}

// Where the picker was opened from, to go back there when it closes: drawing the page again replaces the buttons, which
// would send someone using a keyboard or a screen reader back to the top
const OPENERS = [".hit", ".slot-button", ".map-button"];
let opener = null;

function openPicker(target) {
  if (target === "graph") return showGraphs();
  if (!picker.open) {
    opener = OPENERS.find((kind) => document.activeElement?.closest(kind));
    // On a phone on its side the watch starts below the heading: bring the whole of it into view beside the picker
    if (sideways.matches && $(".composer").getBoundingClientRect().top > 0) $(".composer").scrollIntoView({ behavior: "instant" });
    picker.show();
    placePicker();
  }
  choose(target);
  if (matchMedia("(pointer: fine)").matches) search.focus();
}

function step(by) {
  const targets = currentTargets();
  const i = targets.indexOf(selected);
  choose(targets[(i + by + targets.length) % targets.length]);
}
$("#picker-prev").addEventListener("click", () => step(-1));
$("#picker-next").addEventListener("click", () => step(1));

// ---------- What shows beside the value: Auto, icon, label or both, for the position the picker is on ----------

const showSwitch = $("#show-switch");
const showNote = $("#show-note");
const SHOW_NOTES = {
  0: t("setup.showFits0", "There isn't room here for an icon or a name."),
  1: t("setup.showFits1", "There isn't room here for that, so the watch shows the icon."),
  2: t("setup.showFits2", "There isn't room here for that, so the watch shows the name."),
  3: t("setup.showFits3", "There isn't room here for that, so the watch shows both."),
};
let shownNow = {};

// The body slot a picker position belongs to (the second line of a lower row shares its slot), or 0 for the top
// and bottom lines, which show no icon or label
function slotOf(target) {
  const match = /^[st](\d+)$/.exec(target || "");
  return match ? Number(match[1]) : 0;
}

// The centre of a large band shows its icon or its label in the icon's place, never both
function isBadge(layout, slot) {
  return layout.bands.some((b) => b.kind === "large" && b.slots.length === 3 && b.slots[1] === slot);
}

function renderShowSwitch(layout) {
  const slot = picker.open && tab === "field" ? slotOf(selected) : 0;
  showSwitch.hidden = !slot;
  showNote.hidden = true;
  if (!slot) return;
  const choice = slotChoice(settings, slot);
  const shown = shownNow[slot];
  for (const button of showSwitch.querySelectorAll("button")) {
    const value = Number(button.dataset.choice);
    button.setAttribute("aria-pressed", String(value === choice));
    // In Auto, what Auto picked on this screen is marked softly
    button.classList.toggle("auto-pick", choice === 0 && value !== 0 && value === shown);
    button.hidden = value === 3 && isBadge(layout, slot);
  }
  if (choice !== 0 && shown !== undefined && shown !== choice) {
    showNote.textContent = SHOW_NOTES[shown];
    showNote.hidden = false;
  }
}

showSwitch.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-choice]");
  const slot = slotOf(selected);
  if (!button || !slot) return;
  settings.labels = withSlotChoice(settings, slot, Number(button.dataset.choice));
  render();
});

// ---------- Colour: the picker's second tab, for every value on the screen (only with ?beta for now) ----------
//
// The watch draws each value in the colour its setup code chose (assets/js/colours.js). A 64-colour watch gets its
// 64 colours as swatches; a 16-bit watch gets a colour wheel and brightness slider, snapped to the nearest colour it
// can show, with a row of quick colours above. Either way the watch above changes as the colour does.

const tabs = $("#picker-tabs");
const colourPanel = $("#colour-panel");
const groupsPanel = $("#picker-groups");
const swatches = $("#colour-swatches");
const wheelBox = $("#wheel-box");
const wheel = $("#wheel");
const wheelCanvas = $("#wheel-canvas");
const wheelHandle = $("#wheel-handle");
const brightness = $("#brightness");
let tab = "field";
// Where the wheel is: hue (degrees), saturation and brightness (0 to 1), kept apart from the snapped colour so the
// handle doesn't jump as the watch's colours round it
let hsv = [0, 0, 1];
let wheelDrawnFor = null;
// Quick colours on 16-bit watches: the greys, then a bright set (palette colours, the shortest in a code)
const QUICK = ["#ffffff", "#aaaaaa", "#555555", "#ff5555", "#ffaa00", "#ffff55", "#55ff55", "#55ffff", "#55aaff", "#aa55ff", "#ff55aa"];

const colourCount = () => coloursOn(device);
// A place's default colour: white, or for a second line the grey its secondLineShade setting gives
const defaultColour = (place) => (place.startsWith("t") ? shadeColour() : WHITE);
const placeColour = (place) => shownColour(settings, place, colourCount()) || snap(defaultColour(place), colourCount());

// Colours make sense only where there's a value: not for an empty place, the bottom line's battery icon or the battery
// and GPS pair (drawn in its own colours wherever it is)
function colourable(place) {
  if (!place || place === "graph" || !(colourProperty(place) in settings)) return false;
  const key = fieldsById.get(Number(settings[place]))?.key;
  return Boolean(key) && !(place === "bottom" && key === "BATTERY") && key !== "BATTERY_GPS" && key !== "BATTERY_GPS_SMALL";
}

function showTab(name) {
  tab = colourable(selected) ? name : "field";
  for (const button of tabs.querySelectorAll("button")) button.setAttribute("aria-selected", String(button.dataset.tab === tab));
  colourPanel.hidden = tab !== "colour";
  groupsPanel.hidden = tab === "colour";
  search.hidden = tab === "colour";
  if (tab === "colour") renderColours(true);
  renderShowSwitch(effectiveLayout(catalogue, settings.layout, device.width));
}
tabs.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-tab]");
  if (button) showTab(button.dataset.tab);
});
tabs.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  showTab(tab === "field" ? "colour" : "field");
  tabs.querySelector("[aria-selected=true]").focus();
});

function swatch(colour, current) {
  return `<button type="button" class="swatch" data-colour="${colour}" style="--c:${colour}" aria-pressed="${colour === current}" aria-label="${colour}"></button>`;
}

// The swatches (and on 16-bit watches the wheel) for the place the picker is on. fresh: the place or watch changed,
// so the wheel moves to the place's colour
function renderColours(fresh = false) {
  tabs.hidden = !colourable(selected);
  $("#tab-dot").style.background = colourable(selected) ? placeColour(selected) : "";
  if (tab !== "colour" || !colourable(selected)) return;
  const count = colourCount();
  const current = placeColour(selected);
  if (count <= 64) {
    const { greys, groups } = paletteGrid();
    swatches.innerHTML = [greys, ...groups].map((group) => group.map((c) => swatch(c, current)).join("")).join(`<span class="break"></span>`);
    wheelBox.hidden = true;
  } else {
    // The quick colours, and any other colour already on this screen, so values are easy to match
    const used = catalogue.colours.places.filter((p) => p !== selected).map((p) => shownColour(settings, p, count)).filter(Boolean);
    const quick = [...new Set([...QUICK.map((c) => snap(c, count)), ...used])];
    swatches.innerHTML = quick.map((c) => swatch(c, current)).join("");
    wheelBox.hidden = false;
    if (fresh) {
      hsv = hexToHsv(current);
      hsv[2] = Math.max(hsv[2], Number(brightness.min) / 100);
    }
    drawWheel();
    placeHandle(current);
  }
  $("#colour-note").textContent = count <= 64
    ? t("setup.colours64", "This watch shows 64 colours.")
    : t("setup.coloursPick", "{count} colours to choose from.", { count: number(4096) });
}

swatches.addEventListener("click", (event) => {
  const button = event.target.closest(".swatch");
  if (!button) return;
  if (!wheelBox.hidden) {
    hsv = hexToHsv(button.dataset.colour);
    hsv[2] = Math.max(hsv[2], Number(brightness.min) / 100);
  }
  setColour(button.dataset.colour);
});

// Stores a colour for the place the picker is on, as the setting the watch reads, and redraws (at most once a frame
// while the wheel is dragged)
let colourFrame = 0;
function setColour(colour) {
  setPlaceColour(settings, selected, colour, colourCount(), snap(defaultColour(selected), colourCount()));
  if (colourFrame) return;
  colourFrame = requestAnimationFrame(() => {
    colourFrame = 0;
    render();
  });
}

// The wheel: hue around, saturation out from the centre, at the slider's brightness
function drawWheel() {
  const size = Math.round(wheel.clientWidth * Math.min(devicePixelRatio || 1, 2));
  const key = `${size}:${hsv[2].toFixed(3)}`;
  if (!size || wheelDrawnFor === key) return;
  wheelDrawnFor = key;
  wheelCanvas.width = wheelCanvas.height = size;
  const context = wheelCanvas.getContext("2d");
  const image = context.createImageData(size, size);
  const r = size / 2;
  const v = hsv[2];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - r;
      const dy = y + 0.5 - r;
      const d = Math.hypot(dx, dy) / r;
      if (d > 1.005) continue;
      const h = (Math.atan2(dy, dx) * 180) / Math.PI + 360;
      const s = Math.min(1, d);
      const k = (n) => (n + h / 60) % 6;
      const c = (n) => 255 * (v - v * s * Math.max(0, Math.min(k(n), 4 - k(n), 1)));
      const i = (y * size + x) * 4;
      image.data[i] = c(5);
      image.data[i + 1] = c(3);
      image.data[i + 2] = c(1);
      // A soft edge
      image.data[i + 3] = d > 1 ? 255 * (1.005 - d) / 0.005 : 255;
    }
  }
  context.putImageData(image, 0, 0);
  brightness.value = String(Math.round(hsv[2] * 100));
  brightness.style.setProperty("--hue", hsvToHex(hsv[0], hsv[1], 1));
}

function placeHandle(colour) {
  const angle = (hsv[0] * Math.PI) / 180;
  wheelHandle.style.left = `${50 + 50 * hsv[1] * Math.cos(angle)}%`;
  wheelHandle.style.top = `${50 + 50 * hsv[1] * Math.sin(angle)}%`;
  wheelHandle.style.setProperty("--c", colour);
  brightness.style.setProperty("--c", colour);
  wheel.setAttribute("aria-valuenow", String(Math.round(hsv[0])));
  wheel.setAttribute("aria-valuetext", colour);
}

function fromWheel() {
  const colour = snap(hsvToHex(...hsv), colourCount());
  placeHandle(colour);
  brightness.style.setProperty("--hue", hsvToHex(hsv[0], hsv[1], 1));
  setColour(colour);
}

function pointAt(event) {
  const box = wheel.getBoundingClientRect();
  const dx = event.clientX - (box.left + box.width / 2);
  const dy = event.clientY - (box.top + box.height / 2);
  hsv[0] = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  hsv[1] = Math.min(1, Math.hypot(dx, dy) / (box.width / 2));
  fromWheel();
}
wheel.addEventListener("pointerdown", (event) => {
  wheel.setPointerCapture(event.pointerId);
  wheel.classList.add("dragging");
  pointAt(event);
});
wheel.addEventListener("pointermove", (event) => {
  if (wheel.hasPointerCapture(event.pointerId)) pointAt(event);
});
for (const type of ["pointerup", "pointercancel"]) wheel.addEventListener(type, () => wheel.classList.remove("dragging"));
// Keys: left and right turn the hue, up and down move out from the centre and back
wheel.addEventListener("keydown", (event) => {
  const steps = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[event.key];
  if (!steps) return;
  event.preventDefault();
  hsv[0] = (hsv[0] + steps[0] + 360) % 360;
  hsv[1] = Math.min(1, Math.max(0, hsv[1] + steps[1]));
  fromWheel();
});
brightness.addEventListener("input", () => {
  hsv[2] = Number(brightness.value) / 100;
  drawWheel();
  fromWheel();
});

function closePicker() {
  picker.close();
}

picker.addEventListener("close", () => {
  // The field chosen can move the places from beside the watch into the list: then the same place there
  const from = opener && selected ? [opener, ...OPENERS].map((kind) => `${kind}[data-target="${selected}"]`) : [];
  selected = null;
  tab = "field";
  render();
  // Once the places beside the watch are drawn too (render)
  requestAnimationFrame(() => {
    if (picker.open || (document.activeElement !== document.body && !picker.contains(document.activeElement))) return;
    from.map((place) => $(place)).find((el) => el?.getClientRects().length)?.focus({ preventScroll: true });
  });
});
$("#picker-close").addEventListener("click", closePicker);
picker.addEventListener("click", (event) => {
  const option = event.target.closest(".option");
  if (option) {
    settings[selected] = Number(option.dataset.id);
    closePicker();
  }
});
search.addEventListener("input", () => fillPicker(search.value));
addEventListener("keydown", (event) => {
  if (event.key === "Escape" && picker.open) closePicker();
});

// ---------- Preview ----------

const watch = $("#watch");
watch.addEventListener("click", (event) => {
  const hit = event.target.closest(".hit");
  if (hit) openPicker(hit.dataset.target);
});
watch.addEventListener("keydown", (event) => {
  const hit = event.target.closest(".hit");
  if (hit && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    openPicker(hit.dataset.target);
  }
});

// ---------- Layout choice ----------

function renderLayouts() {
  $("#layouts").innerHTML = catalogue.layouts
    .map((l) => {
      const fits = device.width >= l.minWidth;
      // A layout this watch can't show is drawn on the smallest round screen that can
      const size = fits ? device : { width: l.minWidth, height: l.minWidth, shape: "round" };
      const svg = renderWatch({
        catalogue, width: size.width, height: size.height, shape: size.shape, scaledLabels: fits ? device.scaledLabels : undefined, metric: metric(), iconBase,
        settings: { ...settings, layout: l.id },
      });
      const count = l.bands.reduce((n, b) => n + b.slots.length, 0);
      return `<button type="button" class="layout-option${fits ? "" : " unavailable"}" data-layout="${l.id}" aria-pressed="${settings.layout === l.id}">
        ${svg}<span class="name">${esc(catalogueName("layout", l))}</span><span class="note">${fits ? t("setup.fieldCount", "{count} fields", { count }) : t("setup.bigger", "Needs a bigger screen")}</span></button>`;
    })
    .join("");
}
$("#layouts").addEventListener("click", (event) => {
  const option = event.target.closest(".layout-option");
  if (!option) return;
  settings.layout = Number(option.dataset.layout);
  render();
});

// ---------- Slot list ----------

function slotTargets(layout) {
  const targets = ["top"];
  for (const band of layout.bands) {
    for (const slot of band.slots) {
      targets.push(`s${slot}`);
      if (band.kind === "small" && `t${slot}` in settings) targets.push(`t${slot}`);
    }
  }
  targets.push("bottom");
  return targets;
}

function renderSlots(layout) {
  $("#slots").innerHTML = slotTargets(layout)
    .map((target) => {
      const f = fieldsById.get(settings[target]);
      return `<button type="button" class="slot-button${selected === target ? " selected" : ""}" data-target="${target}">
          ${f ? `<img src="${iconBase}${iconFile(f)}" alt="" width="26" height="26">` : `<span class="blank"></span>`}
          <span class="text"><span class="place">${PLACES[target] || target}</span><span class="name">${f ? esc(fieldName(f)) : NOTHING}</span></span>
          ${colourable(target) && shownColour(settings, target, colourCount()) ? `<span class="colour-dot" style="--c:${shownColour(settings, target, colourCount())}" aria-hidden="true"></span>` : ""}
          <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>`;
    })
    .join("");
}
// ---------- Slot map (wide screens): the watch in the middle, each position's field beside it, joined by a line ----------

const map = $("#slot-map");
const mapLeft = $("#map-left");
const mapRight = $("#map-right");
const mapLines = $("#map-lines");

const mapWide = matchMedia("(min-width: 1240px) and (min-height: 501px)");
const composerBox = $(".composer");
const previewBox = $(".composer .preview");
const pageHead = $(".setup-main .page-head");

// The map only stays on when it fits: each field name on at most two lines, the labels at least 190px wide, and
// both columns inside the preview without spilling over the heading. Labels pack closer before giving up, and then
// the fields go back to the list in the side panel.
// Two lines of a name: long names (a grid reference, many translations) wrap rather than lose the map
const MAP_NAME_MAX = 40;
function mapFits() {
  const buttons = [...map.querySelectorAll(".map-button")];
  if (!buttons.length) return true;
  if (buttons.some((b) => b.offsetWidth < 190 || b.querySelector(".name").offsetHeight > MAP_NAME_MAX)) return false;
  const head = pageHead.getBoundingClientRect().bottom;
  const tops = [mapLeft, mapRight].map((side) => side.firstElementChild?.getBoundingClientRect().top ?? Infinity);
  return previewBox.scrollHeight <= previewBox.clientHeight + 1 && Math.min(...tops) >= head;
}

function renderMap() {
  if (!mapWide.matches) {
    composerBox.classList.remove("map-on", "map-tight");
    mapLeft.innerHTML = mapRight.innerHTML = mapLines.innerHTML = "";
    return;
  }
  composerBox.classList.add("map-on");
  composerBox.classList.remove("map-tight");
  const watchBox = watch.getBoundingClientRect();
  const middle = watchBox.left + watchBox.width / 2;
  const spots = [...watch.querySelectorAll(".hit[data-target]")].map((el) => {
    const r = el.getBoundingClientRect();
    return { target: el.dataset.target, el, r, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const left = [];
  const right = [];
  const centre = [];
  for (const spot of spots) {
    if (spot.x < middle - watchBox.width * 0.08) left.push(spot);
    else if (spot.x > middle + watchBox.width * 0.08) right.push(spot);
    else centre.push(spot);
  }
  // Centre positions (top and bottom lines, the middle badge) go to whichever side has room, top ones left first
  for (const spot of centre.sort((a, b) => a.y - b.y)) (left.length <= right.length ? left : right).push(spot);
  const button = (spot) => {
    if (spot.target === "graph") {
      return `<button type="button" class="map-button" data-target="graph"><span class="place">${esc(t("setup.graph", "Graph"))}</span><span class="name">${esc(graphName())}</span></button>`;
    }
    const f = fieldsById.get(settings[spot.target]);
    return `<button type="button" class="map-button${selected === spot.target ? " selected" : ""}" data-target="${spot.target}">
      <span class="place">${PLACES[spot.target] || spot.target}</span>
      <span class="name">${f ? `<img src="${iconBase}${iconFile(f)}" alt="" width="20" height="20">` : ""}${f ? esc(fieldName(f)) : NOTHING}</span></button>`;
  };
  left.sort((a, b) => a.y - b.y);
  right.sort((a, b) => a.y - b.y);
  mapLeft.innerHTML = left.map(button).join("");
  mapRight.innerHTML = right.map(button).join("");
  if (!mapFits()) {
    composerBox.classList.add("map-tight");
    if (!mapFits()) {
      composerBox.classList.remove("map-on", "map-tight");
      mapLeft.innerHTML = mapRight.innerHTML = mapLines.innerHTML = "";
      return;
    }
  }

  // The buttons change the map's height and so where the watch sits: measure the positions again
  const watchNow = watch.getBoundingClientRect();
  for (const spot of [...left, ...right]) {
    spot.r = spot.el.getBoundingClientRect();
    spot.x = spot.r.left + spot.r.width / 2;
    spot.y = spot.r.top + spot.r.height / 2;
  }
  const centreX = watchNow.left + watchNow.width / 2;

  // Lines from each button to a dot on its position
  const box = map.getBoundingClientRect();
  const lines = [];
  const draw = (spot, side) => {
    const b = (side === "left" ? mapLeft : mapRight).querySelector(`[data-target="${spot.target}"]`).getBoundingClientRect();
    const startX = (side === "left" ? b.right : b.left) - box.left;
    const startY = b.top + b.height / 2 - box.top;
    const bendX = (side === "left" ? watchNow.left - 14 : watchNow.right + 14) - box.left;
    const inset = Math.min(spot.r.width * 0.3, 40);
    const isCentre = Math.abs(spot.x - centreX) < watchNow.width * 0.08;
    const endX = (isCentre ? spot.x : side === "left" ? spot.r.left + inset : spot.r.right - inset) - box.left;
    const endY = spot.y - box.top;
    const on = selected === spot.target ? " on" : "";
    lines.push(`<path class="map-line${on}" data-target="${spot.target}" d="M${startX.toFixed(1)} ${startY.toFixed(1)} H${bendX.toFixed(1)} L${endX.toFixed(1)} ${endY.toFixed(1)}"/>`);
    lines.push(`<circle class="map-dot${on}" data-target="${spot.target}" cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="3.5"/>`);
  };
  left.forEach((spot) => draw(spot, "left"));
  right.forEach((spot) => draw(spot, "right"));
  mapLines.setAttribute("viewBox", `0 0 ${box.width.toFixed(0)} ${box.height.toFixed(0)}`);
  mapLines.innerHTML = lines.join("");
}

// Hovering a button or a position lights up the line between them
function hover(target, on) {
  map.querySelectorAll(`[data-target="${target}"]`).forEach((el) => el.classList.toggle("hover", on));
}
for (const side of [mapLeft, mapRight]) {
  side.addEventListener("click", (event) => {
    const b = event.target.closest(".map-button");
    if (b) openPicker(b.dataset.target);
  });
  side.addEventListener("mouseover", (event) => {
    const b = event.target.closest(".map-button");
    if (b) hover(b.dataset.target, true);
  });
  side.addEventListener("mouseout", (event) => {
    const b = event.target.closest(".map-button");
    if (b) hover(b.dataset.target, false);
  });
}
watch.addEventListener("mouseover", (event) => {
  const t = event.target.closest("[data-target]");
  if (t) hover(t.dataset.target, true);
});
watch.addEventListener("mouseout", (event) => {
  const t = event.target.closest("[data-target]");
  if (t) hover(t.dataset.target, false);
});
let resizeTimer;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    renderMap();
    placePicker();
  }, 80);
});

$("#slots").addEventListener("click", (event) => {
  const button = event.target.closest(".slot-button");
  if (button) openPicker(button.dataset.target);
});

// ---------- Code ----------

function code() {
  return encode(settings, catalogue.setupKeys);
}

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 1800);
}

async function copy(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
  } catch {
    prompt(t("setup.copyThis", "Copy this:"), text);
  }
}

// What usage counting gets: the setup without its waypoint (usage.js)
const usageCode = () => anonymousCode(settings, catalogue.setupKeys);

function copyCode() {
  copy(code(), t("setup.codeCopied", "Code copied"));
  logUse("copy", usageCode(), device.id);
}
$("#copy").addEventListener("click", copyCode);
$("#quick-copy").addEventListener("click", copyCode);
$("#copy-link").addEventListener("click", () => {
  copy(codeLink(code(), device.id), t("setup.linkCopied", "Link copied"));
  logUse("link", usageCode(), device.id);
});
// The phone's own share sheet, where there is one (send the link by message or email, or AirDrop it)
if (navigator.share) {
  $("#share").hidden = false;
  $("#share").addEventListener("click", () => {
    logUse("share", usageCode(), device.id);
    navigator.share({
      title: t("setup.shareTitle", "My Walker Pro setup code"),
      text: t("setup.shareText", "Open this on your phone to put my Walker Pro screen on my watch."),
      url: codeLink(code(), device.id),
    }).catch(() => {});
  });
}

// On a computer, the bar under the watch jumps to the QR code
$("#quick-send").addEventListener("click", () => {
  logUse("send", usageCode(), device.id);
  const box = $("#send-phone");
  box.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  box.classList.remove("flash");
  void box.offsetWidth;
  box.classList.add("flash");
});

// The QR code and the phone button follow the code; the QR is only redrawn when the code changes
let qrFor = "";
function renderHandoff(current) {
  const link = codeLink(current, device.id);
  $("#quick-next").href = link;
  if (qrFor === link) return;
  qrFor = link;
  $("#qr").innerHTML = qrSvg(link, esc(t("setup.qrLabel", "QR code: opens your setup code on your phone")));
}
$("#reset").addEventListener("click", () => {
  settings = defaultSettings(catalogue);
  for (const id of ["units", "paceAveraging", "hrAveraging", "lineIcons"]) $(`#${id}`).value = String(settings[id]);
  $("#showHrZone").value = settings.showHrZone ? "1" : "0";
  syncBars();
  syncTargets();
  syncExtras();
  render();
  toast(t("setup.resetDone", "Back to Walker's screen"));
});
$("#load").addEventListener("click", () => {
  const loaded = decode($("#import").value, catalogue.setupKeys);
  if (!loaded) {
    $("#import-result").textContent = t("setup.badCode", "That isn't a Walker Pro setup code. Check it was copied in full.");
    return;
  }
  settings = normaliseColours({ ...defaultSettings(catalogue), ...loaded }, catalogue.colours.places);
  for (const id of ["units", "paceAveraging", "hrAveraging", "lineIcons"]) $(`#${id}`).value = String(settings[id]);
  $("#showHrZone").value = settings.showHrZone ? "1" : "0";
  syncBars();
  syncTargets();
  syncExtras();
  $("#import-result").textContent = t("setup.loaded", "Loaded. The watch now shows that screen.");
  render();

});

function graphName() {
  const graph = catalogue.graphs.find((g) => g.id === (settings.graph | 0)) || catalogue.graphs[0];
  return catalogueName("graph", graph);
}

// ---------- Everything ----------

// Redrawing replaces the buttons: note which one the keyboard was on, and give it back to the one that takes its place
function buttonCalled(el) {
  if (!el || el === document.body || !el.classList.length) return null;
  const data = [...el.attributes].filter((a) => a.name.startsWith("data-")).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join("");
  return data ? `.${el.classList[0]}${data}` : null;
}

function keepingFocus(redraw) {
  const name = buttonCalled(document.activeElement);
  redraw();
  if (name && document.activeElement === document.body) document.querySelector(name)?.focus({ preventScroll: true });
}

function render() {
  keepingFocus(redraw);
}

function redraw() {
  const layout = effectiveLayout(catalogue, settings.layout, device.width);
  watch.className = `watch${device.shape === "rectangle" ? " rectangle" : ""}`;
  shownNow = {};
  watch.innerHTML = renderWatch({
    catalogue, width: device.width, height: device.height, shape: device.shape, scaledLabels: device.scaledLabels, metric: metric(), iconBase,
    settings, interactive: true, selected, graph: device.premium ? settings.graph : 0, shown: shownNow,
    ...drawnColours(settings, catalogue, device),
  });
  // A layout this site doesn't know (a code from a newer one) shows as Classic, as on the watch
  const chosen = catalogue.layouts[settings.layout] || catalogue.layouts[0];
  $("#device-note").textContent = layout.id !== chosen.id
    ? t("setup.layoutTooBig", "{layout} needs a screen at least {pixels} pixels wide, so this watch shows {shown}.", {
      layout: catalogueName("layout", chosen), pixels: chosen.minWidth, shown: catalogueName("layout", layout),
    })
    : device.amoled
      ? t("setup.sizeAmoled", "{width} × {height} pixels, AMOLED.", { width: device.width, height: device.height })
      : t("setup.size", "{width} × {height} pixels.", { width: device.width, height: device.height });
  // Name each position for screen readers: where it is and what it shows
  watch.querySelectorAll(".hit").forEach((hit) => {
    const f = fieldsById.get(settings[hit.dataset.target]);
    const place = hit.dataset.target === "graph" ? t("setup.graph", "Graph") : PLACES[hit.dataset.target] || hit.dataset.target;
    hit.setAttribute("aria-label", `${place}: ${hit.dataset.target === "graph" ? graphName() : f ? fieldName(f) : NOTHING}`);
  });
  renderLayouts();
  renderGraphs();
  renderLooks();
  renderSlots(layout);
  renderShowSwitch(layout);
  if (picker.open) renderColours();
  requestAnimationFrame(() => keepingFocus(renderMap));
  const current = code();
  $("#code").textContent = current;
  $("#quick-code").textContent = current;
  renderHandoff(current);
  remember(STATE_KEY, JSON.stringify(settings));
}

syncBars();
syncTargets();
syncExtras();
render();
// Everything is in its place: show it, in the same frame as the map's labels
requestAnimationFrame(() => composerBox.classList.add("ready"));
if (linked) toast(t("setup.fromLink", "Screen loaded from your link"));
// The home page links straight to the graph and bar choices
if (location.hash === "#extras-panel") requestAnimationFrame(() => showGraphs(false));
pageReady();
