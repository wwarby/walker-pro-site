import { loadCatalogue, defaultSettings, iconBase, ready } from "./common.js";
import { renderWatch } from "./watch.js";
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

// The setup pitch cycles through the layouts on a big screen, while it is in view
const pitch = document.querySelector("#pitch-watch");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let layout = 4;
draw(pitch, 454, layout);
if (!reduceMotion) {
  let inView = false;
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }).observe(pitch);
  setInterval(() => {
    if (!inView || document.hidden) return;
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

// Field gallery: the page lists every field (_layouts/home.html); the tabs show one group at a time
const gallery = document.querySelector("#field-groups");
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

// Layout gallery, each on the smallest screen that shows it in full
const sizes = [260, 260, 280, 390, 454];
document.querySelectorAll("#layout-gallery .watch").forEach((el) => {
  const id = Number(el.dataset.layout);
  draw(el, sizes[id] ?? 454, id);
});
