// Shared loading for every page
import { initLanguage } from "./i18n.js";

const base = new URL("../", import.meta.url);

export const iconBase = new URL("icons/", base).href;

let cataloguePromise = null;
let devicesPromise = null;

export function loadCatalogue() {
  cataloguePromise ??= fetch(new URL("data/catalogue.json", base)).then((r) => r.json());
  return cataloguePromise;
}

export function loadDevices() {
  devicesPromise ??= fetch(new URL("data/devices.json", base)).then((r) => r.json());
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
    showHrZone: false,
    units: 0,
    icons: 0,
    ...Object.fromEntries((catalogue.targets || []).map((t) => [t.property, t.default])),
    graph: 0,
    ...Object.fromEntries((catalogue.intervals || []).map((t) => [t.property, t.default])),
    ...catalogue.defaults,
  };
}

export const ready = initLanguage();
