// Help page: pick your watch and see only the menu steps for it
import { loadDevices, ready } from "./common.js";
import { t } from "./i18n.js";
import { recall, remember } from "./storage.js";
import { analyticsOptedOut, setAnalyticsOptedOut } from "./usage.js";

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
    "fenix5plus", "fenix5splus", "fenix5xplus", "fr945",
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
// Watches whose data screens can be edited in the Garmin Connect app, so the help page leads with the phone steps.
// Garmin brought this to fēnix 7, epix (Gen 2) and Instinct 2 in 2022 and to the watches built since; older watches
// (fēnix 5 and 6, Forerunner 245, 745 and 945, Venu 2, first MARQ) and the golf watches keep the watch steps first.
// Checked against Garmin's forums and owner's manuals, December 2026.
const PHONE = new Set([
  "fenix7", "fenix7pro", "fenix7pronowifi", "fenix7s", "fenix7spro", "fenix7x", "fenix7xpro", "fenix7xpronowifi",
  "epix2", "epix2pro42mm", "epix2pro47mm", "epix2pro51mm", "fenix843mm", "fenix847mm", "fenix8pro47mm",
  "fenix8solar47mm", "fenix8solar51mm", "fenix943mm", "fenix947mm", "fenix9pro43mm", "fenix9pro47mm", "fenix9pro51mm",
  "fenix9prosolar47mm", "fenix9prosolar51mm", "fenixe", "enduro3", "enduro4", "fr70", "fr165", "fr165m", "fr170",
  "fr170m", "fr255", "fr255m", "fr255s", "fr255sm", "fr265", "fr265s", "fr57042mm", "fr57047mm", "fr955", "fr965",
  "fr970", "marq2", "marq2aviator", "marq3", "d2mach1", "d2mach2", "d2mach2pro", "descentg2", "descentmk343mm",
  "descentmk351mm", "instinct3amoled45mm", "instinct3amoled50mm", "instinctcrossoveramoled", "venu3", "venu3s",
  "venu441mm", "venu445mm", "venux1", "vivoactive5", "vivoactive6",
]);
const familyOf = new Map(Object.entries(FAMILIES).flatMap(([family, ids]) => ids.map((id) => [id, family])));

const [devices] = await Promise.all([loadDevices(), ready]);
const pick = document.querySelector("#watch-pick");
const select = document.querySelector("#help-device");
const result = document.querySelector("#pick-result");
const menus = [...document.querySelectorAll("#menus details[data-family]")];
const phoneRoute = document.querySelector("#phone-route");
const phoneWho = document.querySelector("#phone-who");
const watchRoute = document.querySelector("#watch-route");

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
  // The phone steps lead unless the chosen watch can't use them; the watch steps are folded away beneath them
  const phone = !family || PHONE.has(id);
  phoneRoute.hidden = !phone;
  phoneWho.hidden = !!family;
  watchRoute.classList.toggle("only", !phone);
  watchRoute.open = !phone;
  for (const details of menus) {
    const mine = details.dataset.family === family;
    details.hidden = !!family && !mine;
    details.open = mine;
  }
  result.textContent = !device ? ""
    : phone ? t("help.pick.phone", "Your {watch} can do this from your phone, so start there.", { watch: device.name })
    : t("help.pick.watch", "These are the steps for your {watch}, on the watch itself.", { watch: device.name });
  pick.classList.toggle("chosen", !!family);
}
show("");

select.addEventListener("change", () => {
  if (select.value) remember(DEVICE_KEY, select.value);
  show(select.value);
});

const saved = recall(DEVICE_KEY);
if (saved && familyOf.has(saved)) {
  select.value = saved;
  show(saved);
}

// Privacy: "Don't count my visits", or once chosen, a note that they aren't counted and a link to count them again
const analyticsChoice = document.querySelector("[data-analytics-choice]");
if (analyticsChoice) {
  const optOut = analyticsChoice.querySelector("[data-analytics-opt-out]");
  const optedOut = analyticsChoice.querySelector("[data-analytics-opted-out]");
  const show = (out) => {
    optOut.hidden = out;
    optedOut.hidden = !out;
  };
  show(analyticsOptedOut());
  for (const [link, out] of [[optOut, true], [analyticsChoice.querySelector("[data-analytics-opt-in]"), false]]) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      setAnalyticsOptedOut(out);
      show(out);
    });
  }
}
