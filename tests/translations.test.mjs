// The site's text in every language: nothing missing, and every link, tag and {placeholder} still there, since a
// broken one can break the page. scripts/i18n.py makes these files; this stops a bad one going live.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { parse } from "yaml";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const languages = parse(read("_data/languages.yml"));
const text = Object.fromEntries(languages.map(({ code }) => [code, parse(read(`_data/i18n/${code}.yml`))]));
const catalogue = JSON.parse(read("assets/data/catalogue.json"));

const tags = (html) => [...html.matchAll(/<(\/?\w+)|href="([^"]*)"|id="([^"]*)"|class="([^"]*)"/g)].map((m) => m[0]).sort();
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort();

test("the site is in the store's languages", () => {
  assert.ok(languages.filter((l) => l.enabled).length >= 27);
  assert.deepEqual(readdirSync(new URL("_data/i18n/", root)).sort(), languages.map((l) => `${l.code}.yml`).sort());
});

for (const { code, slug } of languages) {
  test(`${code}: every string, with its tags and placeholders`, () => {
    assert.deepEqual(Object.keys(text[code]).sort(), Object.keys(text.en).sort());
    for (const [key, english] of Object.entries(text.en)) {
      const translated = text[code][key];
      assert.equal(typeof translated, "string", key);
      assert.ok(translated.trim(), `${key} is empty`);
      assert.deepEqual(tags(translated), tags(english), key);
      assert.deepEqual(holes(translated), holes(english), key);
    }
  });

  test(`${code}: every page is there`, () => {
    for (const [key, path] of [["home", ""], ["setup", "setup/"], ["help", "help/"], ["code", "code/"]]) {
      const file = `${slug ? `${slug}/` : ""}${path}index.html`;
      assert.ok(existsSync(new URL(file, root)), file);
      const front = parse(read(file).split("---")[1]);
      assert.equal(front.layout, key, file);
      assert.equal(front.lang ?? "en", code, file);
      assert.equal(front.path_suffix ?? "", path, file);
    }
  });
}

test("the scripts' text and the field names have a translation to look up", () => {
  const strings = /\bt\(\s*"([\w.-]+)",\s*"((?:[^"\\]|\\.)*)"/g;
  for (const file of readdirSync(new URL("assets/js/", root)).filter((f) => f.endsWith(".js"))) {
    for (const [, key, english] of read(`assets/js/${file}`).matchAll(strings)) assert.equal(text.en[key], JSON.parse(`"${english}"`), `${file}: ${key}`);
  }
  for (const f of catalogue.fields) assert.equal(text.en[`field.${f.key}`], f.name);
  for (const l of catalogue.layouts) assert.equal(text.en[`layout.${l.key}`], l.name);
  for (const p of catalogue.progress) assert.equal(text.en[`progress.${p.key}`], p.name);
});

test("every string a layout uses exists", () => {
  for (const dir of ["_layouts/", "_includes/"]) {
    for (const file of readdirSync(new URL(dir, root))) {
      for (const [, key] of read(dir + file).matchAll(/include ta?\.html k=["']([\w.-]+)["']/g)) assert.ok(key in text.en, `${file}: ${key}`);
    }
  }
});
