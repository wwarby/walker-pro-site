// Text for the scripts, in the page's language. Jekyll builds each page once per language (see
// _layouts/base.html) and puts that language's strings in the page as JSON (#i18n); English pages carry none, and
// the English written in each t(key, English) call is used. scripts/i18n.py copies those English strings into
// _data/i18n/en.yml for translating, so write each one as a single double-quoted string.

const root = document.documentElement;
const data = document.getElementById("i18n");
const strings = data ? JSON.parse(data.textContent) : {};

// The page's language code (as in _data/languages.yml) and its address prefix: "" for English, "/de" for German
export const language = root.dataset.lang || "en";
export const base = root.dataset.base || "";

// t(key, English, vars): {name} in the text is filled from vars
export function t(key, english, vars) {
  const text = strings[key] ?? english;
  return vars ? text.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? String(vars[name]) : all)) : text;
}

// Names from the field catalogue (assets/data/catalogue.json)
export function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
export const fieldName = (f) => strings[`field.${f.key}`] ?? f.name;
export const groupName = (group) => strings[`group.${slug(group)}`] ?? group;
export const catalogueName = (kind, item) => strings[`${kind}.${item.key ?? item.property}`] ?? item.name;

// Numbers written the local way (1.234,5 in German)
export function number(value) {
  return new Intl.NumberFormat(root.lang || "en").format(value);
}

// Language menus (header and footer): the choice is kept, so automatic detection never overrides it. The rest of
// the address after the language (a code in #c=..., say) goes along.
for (const menu of document.querySelectorAll("[data-lang-menu]")) {
  menu.addEventListener("change", () => {
    const option = menu.options[menu.selectedIndex];
    try {
      localStorage.setItem("lang", option.dataset.code);
    } catch {
      // Private mode: the choice lasts for this visit only
    }
    location.href = menu.value + location.search + location.hash;
  });
}
