// Language for the site. English is written in the pages themselves; other languages live in
// assets/i18n/<code>.json, keyed by the data-i18n attributes (generate the English file with
// scripts/extract_strings.py). The language is, in order: the visitor's own choice, the language of the
// country their IP address is in (from Cloudflare's trace endpoint), their browser's language, English.

// Add a language here once its file exists in assets/i18n. Codes are BCP 47.
export const LANGUAGES = [
  { code: "en", name: "English" },
];

// Countries to the app's languages (the Walker Pro watch app is translated into all of these)
const COUNTRY_LANGUAGE = {
  AE: "ar", SA: "ar", EG: "ar", MA: "ar", DZ: "ar", JO: "ar", KW: "ar", QA: "ar", OM: "ar", BH: "ar", IQ: "ar", LB: "ar", TN: "ar",
  BG: "bg", CZ: "cs", DK: "da", DE: "de", AT: "de", LI: "de", NL: "nl", EE: "et", FI: "fi", FR: "fr", MC: "fr", LU: "fr",
  GR: "el", CY: "el", IL: "he", HR: "hr", HU: "hu", ID: "id", IT: "it", SM: "it", JP: "ja", KR: "ko", LV: "lv", LT: "lt",
  NO: "nb", PL: "pl", PT: "pt", BR: "pt", AO: "pt", MZ: "pt", RO: "ro", MD: "ro", RU: "ru", BY: "ru", KZ: "ru", SK: "sk",
  SI: "sl", ES: "es", MX: "es", AR: "es", CO: "es", CL: "es", PE: "es", VE: "es", EC: "es", GT: "es", CU: "es", BO: "es",
  DO: "es", HN: "es", PY: "es", SV: "es", NI: "es", CR: "es", PA: "es", UY: "es", SE: "sv", TH: "th", TR: "tr", UA: "uk",
  VN: "vi", CN: "zh-Hans", SG: "zh-Hans", TW: "zh-Hant", HK: "zh-Hant", MO: "zh-Hant", MY: "ms",
};

const STORAGE_KEY = "walkerpro.lang";

function available(code) {
  if (!code) return null;
  const exact = LANGUAGES.find((l) => l.code.toLowerCase() === code.toLowerCase());
  if (exact) return exact.code;
  const base = code.split("-")[0].toLowerCase();
  const match = LANGUAGES.find((l) => l.code.split("-")[0].toLowerCase() === base);
  return match ? match.code : null;
}

async function countryLanguage() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const response = await fetch("https://www.cloudflare.com/cdn-cgi/trace", { signal: controller.signal });
    clearTimeout(timer);
    const country = /^loc=(\w+)/m.exec(await response.text())?.[1];
    return available(COUNTRY_LANGUAGE[country]);
  } catch {
    return null;
  }
}

export async function chooseLanguage() {
  const saved = available(localStorage.getItem(STORAGE_KEY));
  if (saved) return saved;
  if (LANGUAGES.length > 1) {
    const byCountry = await countryLanguage();
    if (byCountry) return byCountry;
  }
  for (const code of navigator.languages || [navigator.language]) {
    const match = available(code);
    if (match) return match;
  }
  return "en";
}

let strings = {};

export function t(key, fallback) {
  return strings[key] ?? fallback;
}

export async function applyLanguage(code) {
  document.documentElement.lang = code;
  if (code === "en") {
    strings = {};
    return;
  }
  try {
    strings = await (await fetch(new URL(`../i18n/${code}.json`, import.meta.url))).json();
  } catch {
    strings = {};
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
  if (["ar", "he"].includes(code.split("-")[0])) document.documentElement.dir = "rtl";
}

export async function initLanguage() {
  const code = await chooseLanguage();
  await applyLanguage(code);
  const select = document.querySelector("#language");
  if (select) {
    select.innerHTML = LANGUAGES.map((l) => `<option value="${l.code}">${l.name}</option>`).join("");
    select.value = code;
    select.closest(".language")?.toggleAttribute("hidden", LANGUAGES.length < 2);
    select.addEventListener("change", () => {
      localStorage.setItem(STORAGE_KEY, select.value);
      location.reload();
    });
  }
  return code;
}
