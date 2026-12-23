// Every setup code a release after 1.0 wrote keeps working here for ever: node --test tests/
//
// tests/fixtures/setup-code-corpus-<version>.json (1.1 on) are frozen corpora a release made as it shipped (exported
// from the app repo, never edited here). The app repo's reference encoder and the watch check the same codes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { encode, decode } from "../assets/js/setupcode.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const { setupKeys } = read("../assets/data/catalogue.json");
const corpora = readdirSync(new URL("./fixtures/", import.meta.url))
  .map((name) => name.match(/^setup-code-corpus-(\d+\.\d+)\.json$/)?.[1])
  .filter((version) => version && version !== "1.0")
  .map((version) => ({ version, corpus: read(`./fixtures/setup-code-corpus-${version}.json`) }));

test("there is a corpus for 1.1", () => {
  assert.ok(corpora.some(({ version }) => version === "1.1"));
});

for (const { version, corpus } of corpora) {
  test(`every ${version} code reads to its setup`, () => {
    for (const { name, code, settings } of corpus.accepted) {
      const got = decode(code, setupKeys);
      assert.deepEqual(Object.fromEntries(Object.keys(settings).map((p) => [p, got[p]])), settings, name);
    }
  });

  test(`every ${version} setup is written as its code`, () => {
    for (const { name, code, settings } of corpus.accepted) assert.equal(encode(settings, setupKeys), code, name);
  });
}
