// The code page: opened on a phone from the setup page's QR code or link. Shows the screen, the code with a big
// Copy button, and what to do next.
import { loadCatalogue, loadDevices, loadOrSay, pageReady, defaultSettings, iconBase, ready } from "./common.js";
import { renderWatch } from "./watch.js";
import { decode, anonymousCode } from "./setupcode.js";
import { drawnColours } from "./colours.js";
import { readLink } from "./handoff.js";
import { t } from "./i18n.js";
import { logUse } from "./usage.js";
import { recall, remember } from "./storage.js";

const [catalogue, devices] = await loadOrSay(loadCatalogue(), loadDevices(), ready);
const $ = (selector) => document.querySelector(selector);
// What usage counting gets for the code on show: the setup without its waypoint (usage.js)
let usage = null;

function show() {
  const { code, deviceId } = readLink();
  const settings = code ? decode(code, catalogue.setupKeys) : null;
  usage = settings ? { code: anonymousCode(settings, catalogue.setupKeys), deviceId } : null;
  $("#code-missing").hidden = !!settings;
  $("#code-card").hidden = !settings;
  if (!settings) {
    $("#code-watch").innerHTML = "";
    return;
  }
  const device = devices.find((d) => d.id === deviceId) || devices.find((d) => d.id === recall("walkerpro.device")) || devices.find((d) => d.id === "fenix7");
  const all = { ...defaultSettings(catalogue), ...settings };
  const watch = $("#code-watch");
  watch.className = `watch${device.shape === "rectangle" ? " rectangle" : ""}`;
  watch.innerHTML = renderWatch({
    catalogue, width: device.width, height: device.height, shape: device.shape, scaledLabels: device.scaledLabels, iconBase,
    metric: all.units === 2 ? false : all.units === 1 ? true : !/^en-US$/i.test(navigator.language),
    settings: all, graph: device.premium ? all.graph : 0, ...drawnColours(all, catalogue, device),
  });
  $("#code").textContent = code;
  $("#edit").href = `../setup/?code=${encodeURIComponent(code)}`;
  if (deviceId && devices.some((d) => d.id === deviceId)) remember("walkerpro.device", deviceId);
  logUse("open", usage.code, deviceId);
}

$("#copy").addEventListener("click", async () => {
  const code = $("#code").textContent;
  if (usage) logUse("phone-copy", usage.code, usage.deviceId);
  try {
    await navigator.clipboard.writeText(code);
  } catch {
    // No clipboard access: select the code so the phone's own Copy works
    const range = document.createRange();
    range.selectNodeContents($("#code"));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    $("#copied").textContent = t("code.selected", "Your phone didn't let the page copy. The code is selected: tap Copy.");
    return;
  }
  $("#copy").classList.add("done");
  $("#copied").textContent = t("code.copied", "Copied. Now open the Connect IQ Store app.");
});

addEventListener("hashchange", show);
show();
pageReady();
