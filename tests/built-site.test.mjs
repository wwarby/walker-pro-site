// The built site in _site, the very files that go live: every link, script and picture is there, and every page has
// what it needs in every language.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const root = fileURLToPath(new URL("../", import.meta.url));
const site = join(root, "_site");
const ORIGIN = "https://walker-pro.wwarby.com";
assert.ok(existsSync(join(site, "index.html")), "No built site: run scripts/test.sh");

const files = readdirSync(site, { recursive: true }).map(String).filter((f) => statSync(join(site, f)).isFile());
const pages = files.filter((f) => f.endsWith(".html"));
const html = Object.fromEntries(pages.map((f) => [f, readFileSync(join(site, f), "utf8")]));
const languages = parse(readFileSync(join(root, "_data/languages.yml"), "utf8")).filter((l) => l.enabled);
const addressOf = (file) => `/${file.replace(/index\.html$/, "")}`;
// The file GitHub Pages serves for an address on the site, or null
function served(address) {
  const path = decodeURIComponent(address.split(/[?#]/)[0]);
  const file = path.endsWith("/") ? `${path}index.html` : path;
  return existsSync(join(site, file)) && statSync(join(site, file)).isFile() ? file.slice(1) : null;
}

test("every page is there in every language", () => {
  for (const { slug } of languages) for (const page of ["", "setup/", "help/", "code/"]) assert.ok(served(`/${slug ? `${slug}/` : ""}${page}`), `${slug} ${page}`);
  assert.equal(pages.length, languages.length * 4 + 1);
});

test("every link, script, style and picture on every page exists", () => {
  for (const [file, text] of Object.entries(html)) {
    const body = text.replace(/<script type="application\/json"[\s\S]*?<\/script>/g, "");
    const addresses = [...body.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => m[1]);
    for (const [, set] of body.matchAll(/\s(?:srcset|imagesrcset)="([^"]*)"/g)) addresses.push(...set.split(",").map((s) => s.trim().split(/\s+/)[0]));
    for (const address of addresses.map((a) => a.replace(/&amp;/g, "&"))) {
      if (/^(?:mailto:|data:|https?:\/\/(?!walker-pro\.wwarby\.com))/.test(address)) continue;
      const url = new URL(address, ORIGIN + addressOf(file));
      const target = served(url.pathname);
      assert.ok(target, `${file} links to ${address}`);
      const anchor = decodeURIComponent(url.hash.slice(1));
      if (anchor && target.endsWith(".html")) assert.match(html[target], new RegExp(`\\sid="${anchor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`), `${file} links to ${address}`);
    }
  }
});

test("everything the scripts import is there", () => {
  for (const file of files.filter((f) => /\.m?js$/.test(f))) {
    const source = readFileSync(join(site, file), "utf8");
    for (const [, path] of source.matchAll(/^\s*(?:import|export)\b[^"']*["'](\.[^"']+)["']/gm)) assert.ok(served(`/${posix.join(posix.dirname(file), path)}`), `${file} imports ${path}`);
  }
  for (const data of ["catalogue.json", "devices.json"]) JSON.parse(readFileSync(join(site, "assets/data", data), "utf8"));
});

test("every setup and code page has every element its script looks for", () => {
  for (const [page, script] of [["setup", "composer.js"], ["code", "code.js"]]) {
    const ids = new Set([...readFileSync(join(root, "assets/js", script), "utf8").matchAll(/\$\("#([\w-]+)"\)/g)].map((m) => m[1]));
    assert.ok(ids.size > 5);
    for (const { slug } of languages) {
      const file = served(`/${slug ? `${slug}/` : ""}${page}/`);
      for (const id of ids) assert.ok(html[file].includes(`id="${id}"`), `${file} has no #${id}`);
      assert.equal(html[file].match(new RegExp(`src="/assets/js/${script}"`, "g"))?.length, 1, file);
    }
  }
});

test("translated pages carry their language's text for the scripts", () => {
  for (const { code, slug } of languages.filter((l) => l.slug)) {
    const own = parse(readFileSync(join(root, `_data/i18n/${code}.yml`), "utf8"));
    for (const page of ["setup", "code"]) {
      const strings = JSON.parse(html[`${slug}/${page}/index.html`].match(/<script type="application\/json" id="i18n">([\s\S]*?)<\/script>/)[1]);
      assert.deepEqual(strings, own, `${code} ${page}`);
    }
  }
});

test("search engines find every language, and not the code page", () => {
  for (const { slug, hreflang } of languages) {
    for (const page of ["", "setup/", "help/"]) {
      const text = html[served(`/${slug ? `${slug}/` : ""}${page}`)];
      const alternates = Object.fromEntries([...text.matchAll(/rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));
      assert.equal(Object.keys(alternates).length, languages.length + 1);
      assert.equal(text.match(/rel="canonical" href="([^"]+)"/)[1], alternates[hreflang]);
      for (const address of Object.values(alternates)) assert.ok(address.startsWith(ORIGIN) && served(address.slice(ORIGIN.length)), address);
    }
    assert.match(html[served(`/${slug ? `${slug}/` : ""}code/`)], /name="robots" content="noindex"/);
  }
  const listed = [...readFileSync(join(site, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(new Set(listed).size, languages.length * 3);
  for (const address of listed) assert.ok(served(address.slice(ORIGIN.length)), address);
});

test("it was built as the live site is, at its own address, with nothing private in it", () => {
  assert.equal(readFileSync(join(site, "CNAME"), "utf8").trim(), "walker-pro.wwarby.com");
  assert.match(html["setup/index.html"], /i\.wwarby\.com\/s\.js/);
  assert.match(html["setup/index.html"], /s\.js" data-site="walker-pro-site" data-errors/);
  for (const folder of ["tests", "scripts", "contact-worker", "docs", "scratch", "vendor", "node_modules"]) assert.ok(!existsSync(join(site, folder)), folder);
});
