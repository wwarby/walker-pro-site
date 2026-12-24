// Shared loading for every page
import "./i18n.js";

const base = new URL("../", import.meta.url);
// Every script the page needs is here and read (_includes/load-failed.html)
window.pageStarted = true;

// Launch notes and other dated notices show until the end of their data-until day, then stay hidden for good.
// To end one sooner or later, change its date; to remove it, delete the element.
for (const note of document.querySelectorAll("[data-until]")) {
  note.hidden = Date.now() > new Date(`${note.dataset.until}T23:59:59`).getTime();
}

export const iconBase = new URL("icons/", base).href;

let cataloguePromise = null;
let devicesPromise = null;

// The page asks for its data before the scripts are here (_includes/preloads.html): use that, or fetch it if it isn't
// there. A phone changing networks drops a download now and then: try three times before giving up
async function load(name) {
  const early = await globalThis.pageData?.[name];
  if (early) return early;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(new URL(`data/${name}.json`, base));
      if (!response.ok) throw new Error(`${name}.json: ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 700));
    }
  }
}

// For the pages that can't work without their data: say so, with a button to try again (_includes/load-failed.html)
export function loadOrSay(...parts) {
  return Promise.all(parts).catch((error) => {
    window.pageFailed?.();
    throw error;
  });
}
export const pageReady = () => window.pageReady?.();

export function loadCatalogue() {
  cataloguePromise ??= load("catalogue");
  return cataloguePromise;
}

export function loadDevices() {
  devicesPromise ??= load("devices");
  return devicesPromise;
}

// The default settings: Walker's screen, as stored in the catalogue
export function defaultSettings(catalogue) {
  return {
    progress: 1,
    progressGoal: 0,
    progress2: 0,
    progress2Goal: 0,
    ring: 0,
    ringGoal: 0,
    ring2: 0,
    ring2Goal: 0,
    paceAveraging: 5,
    hrAveraging: 0,
    showHrZone: true,
    units: 0,
    icons: 0,
    labels: 0,
    // The colour of each value's second line (catalogue.shades): light grey, its absent value
    secondLineShade: catalogue.setupKeys.find((k) => k.property === "secondLineShade")?.absent ?? 1,
    // The field's icon beside the top and bottom lines' values (catalogue.lineIcons bits): off
    lineIcons: 0,
    ...Object.fromEntries((catalogue.targets || []).map((t) => [t.property, t.default])),
    graph: 0,
    // Every value in its default colour (assets/js/colours.js)
    ...Object.fromEntries((catalogue.colours?.places || []).flatMap((place) => [[`${place}Colour`, 0], [`${place}Rgb`, 0]])),
    ...Object.fromEntries((catalogue.intervals || []).map((t) => [t.property, t.default])),
    ...catalogue.defaults,
  };
}

// Kept for the pages' scripts, which wait on it: the language is built into each page now
export const ready = Promise.resolve();

// Phone menu: the header's menu button shows and hides the links
const header = document.querySelector(".site-header");
const menuButton = header?.querySelector(".menu-toggle");
if (menuButton) {
  const setOpen = (open) => {
    header.classList.toggle("open", open);
    menuButton.setAttribute("aria-expanded", String(open));
  };
  menuButton.addEventListener("click", () => setOpen(!header.classList.contains("open")));
  header.querySelector(".nav").addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
  addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
  matchMedia("(min-width: 761px)").addEventListener("change", () => setOpen(false));
}

// Blocks marked data-reveal fade in as they scroll into view (only those below the fold when the page opens,
// so nothing visible blinks, and nothing is hidden if this script doesn't run)
if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("seen");
      observer.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -6% 0px" });
  for (const el of document.querySelectorAll("[data-reveal]")) {
    if (el.getBoundingClientRect().top < innerHeight) continue;
    el.classList.add("reveal");
    observer.observe(el);
  }
}
