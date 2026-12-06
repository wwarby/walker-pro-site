import { loadCatalogue, loadDevices, defaultSettings, iconBase } from "./common.js";
import { renderWatch } from "./watch.js";
import { iconFile } from "./fields.js";
import { mountWatchCase } from "./watch-case.js";

const catalogue = await loadCatalogue();
const settings = defaultSettings(catalogue);
const metric = !/^en-US$/i.test(navigator.language);

function draw(element, width, layout, extra = {}) {
  element.innerHTML = renderWatch({
    catalogue, width, height: width, shape: "round", metric, iconBase,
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

// Field gallery, grouped. Phone weather is starred: a few of the oldest watches can't show it.
const NEEDS = {
  weather: "Not on the oldest watches (fēnix 5X, D2 Delta, Descent Mk1)",
  solar: "Only on watches with a solar lens",
};
const groups = new Map();
for (const field of catalogue.fields) {
  if (!groups.has(field.group)) groups.set(field.group, []);
  groups.get(field.group).push(field);
}
document.querySelector("#field-groups").innerHTML = [...groups]
  .map(([group, fields]) => `<div class="field-group"><h3>${group}</h3><div class="field-grid">${fields
    .map((f) => `<div class="field-chip"><img src="${iconBase}${iconFile(f)}" alt="" width="26" height="26" loading="lazy">${f.name}${NEEDS[f.needs] ? `<sup title="${NEEDS[f.needs]}">*</sup>` : ""}</div>`)
    .join("")}</div></div>`)
  .join("") + `<p class="muted field-note">* Phone weather isn't available on the fēnix 5X, D2 Delta and Descent Mk1. Solar intensity needs a watch with a solar lens.</p>`;
document.querySelector("#fact-fields").textContent = catalogue.fields.length;

// Layout gallery, each on the smallest screen that shows it in full
const sizes = [260, 260, 280, 390, 454];
const blurbs = ["Walker's screen, 7 fields", "Bigger digits, 5 fields", "9 fields, most watches", "11 fields, 360px and up", "13 fields, 416px and up"];
document.querySelector("#layout-gallery").innerHTML = catalogue.layouts
  .map((l, i) => `<figure><div class="watch" data-layout="${l.id}"></div><figcaption>${l.name}<span>${blurbs[i] ?? ""}</span></figcaption></figure>`)
  .join("");
document.querySelectorAll("#layout-gallery .watch").forEach((el) => {
  const id = Number(el.dataset.layout);
  draw(el, sizes[id] ?? 454, id);
});

loadDevices().then((devices) => {
  document.querySelector("#fact-watches").textContent = devices.length;
});
