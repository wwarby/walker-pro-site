import { loadCatalogue, loadDevices, defaultSettings, iconBase, ready } from "./common.js";
import { t, fieldName, groupName, catalogueName, slug } from "./i18n.js";
import { renderWatch } from "./watch.js";
import { iconFile } from "./fields.js";
import { mountWatchCase } from "./watch-case.js";

const [catalogue] = await Promise.all([loadCatalogue(), ready]);
const settings = defaultSettings(catalogue);
const metric = !/^en-US$/i.test(navigator.language);

function draw(element, width, layout, extra = {}, graph = 0) {
  element.innerHTML = renderWatch({
    catalogue, width, height: width, shape: "round", metric, iconBase, graph,
    settings: { ...settings, layout, ...extra },
  });
}

mountWatchCase(document.querySelector(".hero-visual .watch-case"));
draw(document.querySelector("#hero-watch"), 260, 0);

// The setup pitch cycles through the layouts on a big screen
const pitch = document.querySelector("#pitch-watch");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let layout = 4;
draw(pitch, 454, layout);
if (!reduceMotion) {
  setInterval(() => {
    layout = (layout + 1) % catalogue.layouts.length;
    draw(pitch, 454, layout);
  }, 2600);
}

// The newer features, each on its own screen
const SHOWCASE = {
  zones: [280, 0, { progress: 15, progress2: 16 }],
  rings: [280, 0, { ring: 1, ring2: 15 }],
  graph: [280, 0, {}, 1],
  intervals: [280, 0, { s3: 106, s5: 107, s2: 104 }],
};
document.querySelectorAll("[data-show]").forEach((el) => {
  const [width, layout, extra, graph] = SHOWCASE[el.dataset.show];
  draw(el, width, layout, extra, graph);
});

// Field gallery: a tab for each group, phone weather and solar starred (not every watch has them)
const NEEDS = {
  weather: t("home.needsWeather", "Not on the oldest watches (fēnix 5X, D2 Delta, Descent Mk1)"),
  solar: t("home.needsSolar", "Only on watches with a solar lens"),
};
const groups = new Map();
for (const field of catalogue.fields) {
  if (!groups.has(field.group)) groups.set(field.group, []);
  groups.get(field.group).push(field);
}
const groupList = [...groups];
const gallery = document.querySelector("#field-groups");
gallery.innerHTML = `<div class="field-tabs" role="tablist" aria-label="${t("home.fieldGroups", "Field groups")}">${groupList
  .map(([group, fields], i) => `<button type="button" class="field-tab" role="tab" id="tab-${slug(group)}" aria-controls="group-${slug(group)}"
    aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${groupName(group)}<span class="count">${fields.length}</span></button>`)
  .join("")}</div>` + groupList
  .map(([group, fields], i) => `<div class="field-tab-panel" role="tabpanel" id="group-${slug(group)}" aria-labelledby="tab-${slug(group)}"${i ? " hidden" : ""}>
    <div class="field-grid">${fields
      .map((f) => `<div class="field-chip"><img src="${iconBase}${iconFile(f)}" alt="" width="26" height="26">${fieldName(f)}${NEEDS[f.needs] ? `<sup title="${NEEDS[f.needs]}">*</sup>` : ""}</div>`)
      .join("")}</div></div>`)
  .join("") + `<p class="muted field-note">${t("home.fieldNote", "* Phone weather isn't available on the fēnix 5X, D2 Delta and Descent Mk1. Solar intensity needs a watch with a solar lens.")}</p>`;

const tabs = [...gallery.querySelectorAll(".field-tab")];
function showGroup(tab, focus = false) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
  }
  if (focus) tab.focus();
  tab.scrollIntoView({ block: "nearest", inline: "nearest" });
}
gallery.addEventListener("click", (event) => {
  const tab = event.target.closest(".field-tab");
  if (tab) showGroup(tab);
});
gallery.addEventListener("keydown", (event) => {
  const i = tabs.indexOf(document.activeElement);
  if (i < 0) return;
  const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!by) return;
  event.preventDefault();
  showGroup(tabs[(i + by + tabs.length) % tabs.length], true);
});
document.querySelector("#fact-fields").textContent = catalogue.fields.length;

// Layout gallery, each on the smallest screen that shows it in full
const sizes = [260, 260, 280, 390, 454];
const blurbs = [
  t("home.layout0", "Walker's screen, 7 fields"),
  t("home.layout1", "Bigger digits, 5 fields"),
  t("home.layout2", "9 fields, most watches"),
  t("home.layout3", "11 fields, 360px and up"),
  t("home.layout4", "13 fields, 416px and up"),
];
document.querySelector("#layout-gallery").innerHTML = catalogue.layouts
  .map((l, i) => `<figure><div class="watch" data-layout="${l.id}"></div><figcaption>${catalogueName("layout", l)}<span>${blurbs[i] ?? ""}</span></figcaption></figure>`)
  .join("");
document.querySelectorAll("#layout-gallery .watch").forEach((el) => {
  const id = Number(el.dataset.layout);
  draw(el, sizes[id] ?? 454, id);
});

loadDevices().then((devices) => {
  document.querySelector("#fact-watches").textContent = devices.length;
});
