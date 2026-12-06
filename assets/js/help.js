// Help page: pick your watch and see only the menu steps for it
import { loadDevices, ready } from "./common.js";
import { t } from "./i18n.js";

const DEVICE_KEY = "walkerpro.device";

// Which menus each watch uses, checked against each watch's Garmin owner's manual ("Customizing the Data
// Screens"), December 2026. The steps themselves are in help/index.html, one <details> per family.
const FAMILIES = {
  menu: [
    "fenix6pro", "fenix6spro", "fenix6xpro", "fenix7", "fenix7pro", "fenix7pronowifi", "fenix7s", "fenix7spro",
    "fenix7x", "fenix7xpro", "fenix7xpronowifi", "epix2", "epix2pro42mm", "epix2pro47mm", "epix2pro51mm",
    "fr745", "fr945lte", "fr955", "fr965", "marq2", "marq2aviator", "marqadventurer", "marqathlete", "marqaviator",
    "marqcaptain", "marqcommander", "marqdriver", "marqexpedition", "marqgolfer", "d2mach1", "descentg2",
    "descentmk2", "descentmk2s", "descentmk343mm", "descentmk351mm", "instinct3amoled45mm", "instinct3amoled50mm",
  ],
  menuSettings: [
    "fenix5plus", "fenix5splus", "fenix5x", "fenix5xplus", "d2delta", "d2deltapx", "d2deltas", "descentmk1", "fr945",
    "instinctcrossoveramoled",
  ],
  up: ["fr165", "fr165m", "fr245m", "fr255", "fr255m", "fr255s", "fr255sm", "fr265", "fr265s"],
  start: [
    "fenix843mm", "fenix847mm", "fenix8pro47mm", "fenix8solar47mm", "fenix8solar51mm", "fenix943mm", "fenix947mm",
    "fenix9pro43mm", "fenix9pro47mm", "fenix9pro51mm", "fenix9prosolar47mm", "fenix9prosolar51mm", "fenixe",
    "enduro3", "enduro4", "fr70", "fr170", "fr170m", "fr57042mm", "fr57047mm", "fr970", "d2mach2", "d2mach2pro",
    "marq3",
  ],
  swipe: ["venu441mm", "venu445mm", "venux1", "vivoactive6", "approachs7243mm", "approachs7247mm"],
  pressA: ["venu3", "venu3s", "vivoactive5"],
  holdB: ["venu2", "venu2s", "venu2plus", "venusq2", "venusq2m", "d2airx10"],
  s50: ["approachs50"],
  s70: ["approachs7042mm", "approachs7047mm"],
};
const familyOf = new Map(Object.entries(FAMILIES).flatMap(([family, ids]) => ids.map((id) => [id, family])));

const [devices] = await Promise.all([loadDevices(), ready]);
const pick = document.querySelector("#watch-pick");
const select = document.querySelector("#help-device");
const result = document.querySelector("#pick-result");
const menus = [...document.querySelectorAll("#menus details[data-family]")];

// Watches sorted by name, grouped by series ("fēnix 7 Pro" goes under fēnix)
const series = (name) => name.split(" ")[0].replace(/[^\p{L}\p{N}]/gu, "") || name;
const groups = new Map();
for (const d of [...devices].filter((d) => familyOf.has(d.id)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true, sensitivity: "base" }))) {
  const key = series(d.name);
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(d);
}
const option = (d) => `<option value="${d.id}">${d.name.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</option>`;
select.insertAdjacentHTML(
  "beforeend",
  [...groups].map(([, list]) => (list.length > 1 ? `<optgroup label="${list[0].name.split(" ")[0]}">${list.map(option).join("")}</optgroup>` : option(list[0]))).join(""),
);
pick.hidden = false;

function show(id) {
  const family = familyOf.get(id);
  const device = devices.find((d) => d.id === id);
  for (const details of menus) {
    const mine = details.dataset.family === family;
    details.hidden = !!family && !mine;
    details.open = mine;
  }
  result.textContent = device ? t("help.stepsFor", "These are the steps for your {watch}.", { watch: device.name }) : "";
  pick.classList.toggle("chosen", !!family);
}

select.addEventListener("change", () => {
  if (select.value) localStorage.setItem(DEVICE_KEY, select.value);
  show(select.value);
});

const saved = localStorage.getItem(DEVICE_KEY);
if (saved && familyOf.has(saved)) {
  select.value = saved;
  show(saved);
}
