// Language for the site. English is written in the pages and scripts themselves; every other language is one file,
// assets/i18n/<code>.json, keyed by the pages' data-i18n attributes, the scripts' t(key, English) calls and the
// field catalogue (scripts/extract_strings.py lists them all in assets/i18n/en.json). A key a file doesn't have
// yet shows in English.
//
// Which language: the one picked in the header (kept for good), else the language of the country the visitor is
// in, from Cloudflare's location for their IP address (looked up once, then remembered), else their browser's
// language, else English. ?lang=de in the address picks a language too.

// Every language the Walker Pro watch app is translated into. Codes are BCP 47; the watch app's Garmin codes
// are in brackets. Add a language here once its file exists in assets/i18n.
export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "ar", name: "العربية" }, // ara
  { code: "bg", name: "Български" }, // bul
  { code: "cs", name: "Čeština" }, // ces
  { code: "da", name: "Dansk" }, // dan
  { code: "de", name: "Deutsch" }, // deu
  { code: "el", name: "Ελληνικά" }, // gre
  { code: "es", name: "Español" }, // spa
  { code: "et", name: "Eesti" }, // est
  { code: "fi", name: "Suomi" }, // fin
  { code: "fr", name: "Français" }, // fre
  { code: "he", name: "עברית" }, // heb
  { code: "hr", name: "Hrvatski" }, // hrv
  { code: "hu", name: "Magyar" }, // hun
  { code: "id", name: "Bahasa Indonesia" }, // ind
  { code: "it", name: "Italiano" }, // ita
  { code: "ja", name: "日本語" }, // jpn
  { code: "ko", name: "한국어" }, // kor
  { code: "lt", name: "Lietuvių" }, // lit
  { code: "lv", name: "Latviešu" }, // lav
  { code: "ms", name: "Bahasa Melayu" }, // zsm
  { code: "nb", name: "Norsk" }, // nob
  { code: "nl", name: "Nederlands" }, // dut
  { code: "pl", name: "Polski" }, // pol
  { code: "pt", name: "Português" }, // por
  { code: "ro", name: "Română" }, // ron
  { code: "ru", name: "Русский" }, // rus
  { code: "sk", name: "Slovenčina" }, // slo
  { code: "sl", name: "Slovenščina" }, // slv
  { code: "sv", name: "Svenska" }, // swe
  { code: "th", name: "ไทย" }, // tha
  { code: "tr", name: "Türkçe" }, // tur
  { code: "uk", name: "Українська" }, // ukr
  { code: "vi", name: "Tiếng Việt" }, // vie
  { code: "zh-Hans", name: "简体中文" }, // zhs
  { code: "zh-Hant", name: "繁體中文" }, // zht
];

const RTL = ["ar", "he"];

// Browser codes that differ from ours
const ALIASES = {
  no: "nb", nn: "nb", iw: "he", in: "id", zh: "zh-Hans", "zh-cn": "zh-Hans", "zh-sg": "zh-Hans", "zh-my": "zh-Hans",
  "zh-tw": "zh-Hant", "zh-hk": "zh-Hant", "zh-mo": "zh-Hant",
};

// Countries to languages. Countries with several big languages (Switzerland, Belgium, Canada, India...) are left
// out, so the browser's language decides there.
const COUNTRY_LANGUAGE = {
  AE: "ar", SA: "ar", EG: "ar", MA: "ar", DZ: "ar", JO: "ar", KW: "ar", QA: "ar", OM: "ar", BH: "ar", IQ: "ar", LB: "ar", TN: "ar",
  BG: "bg", CZ: "cs", DK: "da", DE: "de", AT: "de", LI: "de", NL: "nl", EE: "et", FI: "fi", FR: "fr", MC: "fr", LU: "fr",
  GR: "el", CY: "el", IL: "he", HR: "hr", HU: "hu", ID: "id", IT: "it", SM: "it", JP: "ja", KR: "ko", LV: "lv", LT: "lt",
  NO: "nb", PL: "pl", PT: "pt", BR: "pt", AO: "pt", MZ: "pt", RO: "ro", MD: "ro", RU: "ru", BY: "ru", KZ: "ru", SK: "sk",
  SI: "sl", ES: "es", MX: "es", AR: "es", CO: "es", CL: "es", PE: "es", VE: "es", EC: "es", GT: "es", CU: "es", BO: "es",
  DO: "es", HN: "es", PY: "es", SV: "es", NI: "es", CR: "es", PA: "es", UY: "es", SE: "sv", TH: "th", TR: "tr", UA: "uk",
  VN: "vi", CN: "zh-Hans", SG: "zh-Hans", TW: "zh-Hant", HK: "zh-Hant", MO: "zh-Hant", MY: "ms", BN: "ms",
};

const CHOSEN_KEY = "walkerpro.lang"; // picked by the visitor
const AUTO_KEY = "walkerpro.autolang"; // worked out on their first visit

function store(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or storage switched off: the choice lasts for this page only
  }
}

function stored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Our code for a language code from anywhere, or null when the site isn't in that language
export function available(code) {
  if (!code) return null;
  const lower = code.toLowerCase();
  const exact = LANGUAGES.find((l) => l.code.toLowerCase() === lower);
  if (exact) return exact.code;
  if (lower.startsWith("zh")) {
    if (/hant|-tw|-hk|-mo/.test(lower)) return available("zh-Hant");
    return available("zh-Hans");
  }
  const base = lower.split("-")[0];
  const aliased = ALIASES[lower] || ALIASES[base];
  if (aliased) return available(aliased);
  const match = LANGUAGES.find((l) => l.code.split("-")[0].toLowerCase() === base);
  return match ? match.code : null;
}

// The visitor's country from Cloudflare, which places every visitor by IP address. The site's own
// /cdn-cgi/trace answers when its DNS record is proxied through Cloudflare; otherwise Cloudflare's public one
// does (it allows any site to read it). Gives up after 1.5 seconds.
async function country() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    for (const url of ["/cdn-cgi/trace", "https://www.cloudflare.com/cdn-cgi/trace"]) {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) continue;
        const found = /^loc=([A-Z]{2})$/m.exec(await response.text())?.[1];
        if (found) return found;
      } catch (error) {
        if (controller.signal.aborted) return null;
      }
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function browserLanguage() {
  for (const code of navigator.languages || [navigator.language]) {
    const match = available(code);
    if (match) return match;
  }
  return null;
}

export async function chooseLanguage() {
  const fromLink = available(new URLSearchParams(location.search).get("lang"));
  if (fromLink) {
    store(CHOSEN_KEY, fromLink);
    return fromLink;
  }
  const chosen = available(stored(CHOSEN_KEY));
  if (chosen) return chosen;
  const auto = available(stored(AUTO_KEY));
  if (auto) return auto;
  const byCountry = available(COUNTRY_LANGUAGE[await country()]);
  const code = byCountry || browserLanguage() || "en";
  store(AUTO_KEY, code);
  return code;
}

let strings = {};
let current = "en";

export function language() {
  return current;
}

// A string in the page's language: t(key, English, vars). Write the English as one double-quoted string so
// scripts/extract_strings.py finds it. {name} in the text is filled from vars.
export function t(key, english, vars) {
  const text = strings[key] ?? english;
  return vars ? text.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? String(vars[name]) : all)) : text;
}

// Names from the field catalogue (assets/data/catalogue.json)
export const fieldName = (f) => t(`field.${f.key}`, f.name);
export const groupName = (group) => t(`group.${slug(group)}`, group);
export const catalogueName = (kind, item) => t(`${kind}.${item.key ?? item.property}`, item.name);
export function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// Numbers written the local way (1.234,5 in German)
export function number(value) {
  return new Intl.NumberFormat(current).format(value);
}

function done() {
  document.documentElement.classList.remove("i18n-wait");
}

export async function applyLanguage(code) {
  current = code;
  const root = document.documentElement;
  root.lang = code;
  root.dir = RTL.includes(code) ? "rtl" : "ltr";
  if (code === "en") {
    strings = {};
    done();
    return;
  }
  try {
    const response = await fetch(new URL(`../i18n/${code}.json`, import.meta.url));
    strings = await response.json();
  } catch {
    strings = {};
    done();
    return;
  }
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const value = strings[el.dataset.i18n];
    if (value != null) el.innerHTML = value;
  });
  document.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    for (const pair of el.dataset.i18nAttr.split(";")) {
      const [attr, key] = pair.split(":");
      if (strings[key] != null) el.setAttribute(attr, strings[key]);
    }
  });
  done();
}

// The picker in the header: a globe and the language's short code over a native select, so phones get their
// own list. Picking a language keeps it for every later visit.
function mountPicker(code) {
  const select = document.querySelector("#language");
  if (!select) return;
  const sorted = [...LANGUAGES].sort((a, b) => a.name.localeCompare(b.name, "en"));
  select.innerHTML = sorted.map((l) => `<option value="${l.code}" lang="${l.code}">${l.name}</option>`).join("");
  select.value = code;
  const label = select.closest(".lang-pick");
  label.querySelector(".lang-code").textContent = code.split("-")[0].toUpperCase();
  label.hidden = LANGUAGES.length < 2;
  select.addEventListener("change", () => {
    store(CHOSEN_KEY, select.value);
    // Drop ?lang= so the address doesn't override the new choice
    const url = new URL(location.href);
    url.searchParams.delete("lang");
    location.replace(url);
  });
}

export async function initLanguage() {
  // Never leave the page hidden, whatever happens below
  const safety = setTimeout(done, 2500);
  let code = "en";
  try {
    code = await chooseLanguage();
    await applyLanguage(code);
  } finally {
    clearTimeout(safety);
    done();
  }
  mountPicker(code);
  return code;
}
