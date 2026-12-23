// Every setup code Walker Pro 1.0 wrote keeps working here for ever: node --test tests/
//
// tests/fixtures/setup-code-corpus-1.0.json is a frozen corpus (exported from the app repo, never edited here): 168
// codes 1.0 wrote, codes older and newer than 1.0, and damaged codes. The app repo's reference encoder and the watch
// check the same corpus. These tests also attack the decoder the ways codes get damaged when people copy and paste.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encode, decode, crc8 } from "../assets/js/setupcode.js";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const { setupKeys } = read("../assets/data/catalogue.json");
const corpus = read("./fixtures/setup-code-corpus-1.0.json");
const ONE_ZERO = Object.keys(corpus.accepted[0].settings);
const byProperty = new Map(setupKeys.map((k) => [k.property, k]));
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const pick = (settings, properties) => Object.fromEntries(properties.map((p) => [p, settings[p]]));
const oneZero = (settings) => pick(settings, ONE_ZERO);

// A tiny seeded random number generator, so every run tries the same cases
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function varint(value, out) {
  do {
    const byte = value % 128;
    value = Math.floor(value / 128);
    out.push(value ? byte | 0x80 : byte);
  } while (value);
}

function raw(pairs) {
  const bytes = [1];
  for (const [key, value] of pairs) {
    bytes.push(key);
    varint(value, bytes);
  }
  bytes.push(crc8(bytes));
  return Buffer.from(bytes).toString("base64url");
}

function number(property, value) {
  const { type } = byProperty.get(property);
  return type === "boolean" ? (value ? 1 : 0)
    : type === "tenths" ? Math.round(value * 10)
    : type === "coordinate" ? Math.round((value + 180) * 100000)
    : value;
}

const pairsOf = (settings) => Object.entries(settings).map(([p, v]) => [byProperty.get(p).key, number(p, v)]);

test("every 1.0 code reads to its setup", () => {
  for (const { name, code, settings } of corpus.accepted) assert.deepEqual(oneZero(decode(code, setupKeys)), settings, name);
});

test("every 1.0 setup is written as its code", () => {
  // In the catalogue's own order, as the setup page writes it; settings added since 1.0 are left out
  for (const { name, code, settings } of corpus.accepted) assert.equal(encode(settings, setupKeys), code, name);
});

test("older codes read with their missing setting at its absent value", () => {
  for (const { name, code, settings, expect } of corpus.older) {
    const got = decode(code, setupKeys);
    assert.deepEqual(oneZero(got), settings, name);
    assert.equal(encode(oneZero(got), setupKeys), expect, name);
  }
});

test("newer codes read with settings this site doesn't know skipped", () => {
  for (const { name, code, settings, expect } of corpus.newer) {
    const got = decode(code, setupKeys);
    assert.deepEqual(oneZero(got), settings, name);
    assert.equal(encode(oneZero(got), setupKeys), expect, name);
  }
});

test("damaged codes stay turned down", () => {
  for (const { name, code } of corpus.rejected) assert.equal(decode(code, setupKeys), null, name);
});

test("codes wrapped in links, quotes, spaces and line breaks still read", () => {
  for (const { name, code, settings } of corpus.accepted) {
    const broken = code.match(/.{1,20}/g).join("\n");
    for (const wrapped of [`  ${code}\n`, `“${code}”`, `'${code}'`, ` ${code}​`, broken, `\t${broken}\r\n`,
      `https://walker-pro.wwarby.com/code/#c=${code}&w=fenix7`, `https://walker-pro.wwarby.com/code/#c=${code}`]) {
      assert.deepEqual(oneZero(decode(wrapped, setupKeys)), settings, `${name}: ${JSON.stringify(wrapped)}`);
    }
  }
});

test("every cut is turned down", () => {
  for (const { name, code } of corpus.accepted) {
    for (let n = 0; n < code.length; n++) assert.equal(decode(code.slice(0, n), setupKeys), null, `${name}: first ${n}`);
  }
});

test("every single typo is turned down, or only touches the last character's spare bits", () => {
  for (const { name, code } of corpus.accepted.filter((_, i) => i % 12 === 0)) {
    const original = decode(code, setupKeys);
    for (let i = 0; i < code.length; i++) {
      for (const c of ALPHABET) {
        if (c === code[i]) continue;
        const got = decode(code.slice(0, i) + c + code.slice(i + 1), setupKeys);
        assert.ok(got === null || JSON.stringify(got) === JSON.stringify(original), `${name}: typo at ${i}`);
      }
    }
  }
});

test("codes pasted together are turned down", () => {
  const sample = corpus.accepted.filter((_, i) => i % 8 === 0);
  for (const a of sample) {
    for (const b of sample) {
      for (const joined of [a.code + b.code, `${a.code} ${b.code}`, `${a.code}\n${b.code}`]) {
        assert.equal(decode(joined, setupKeys), null, `${a.name} + ${b.name}`);
      }
    }
  }
});

test("nothing pasted throws", () => {
  const next = random(1);
  const chars = `${ALPHABET} +/=é😀&c=#`;
  for (let n = 0; n < 3000; n++) {
    let text = "";
    for (let i = Math.floor(next() * 300); i > 0; i--) text += chars[Math.floor(next() * chars.length)];
    decode(text, setupKeys);
    const bytes = Array.from({ length: 1 + Math.floor(next() * 200) }, () => Math.floor(next() * 256));
    decode(Buffer.from(bytes).toString("base64url"), setupKeys);
  }
});

test("a code missing any one setting reads with its absent value; missing two, it's turned down", () => {
  for (const { settings } of corpus.accepted.filter((_, i) => i % 4 === 0)) {
    for (const property of ONE_ZERO) {
      const got = decode(raw(pairsOf(settings).filter(([key]) => key !== byProperty.get(property).key)), setupKeys);
      assert.equal(got[property], byProperty.get(property).absent, property);
      for (const other of ONE_ZERO) if (other !== property) assert.equal(got[other], settings[other], other);
    }
  }
  const pairs = pairsOf(corpus.accepted[0].settings);
  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j += 5) {
      assert.equal(decode(raw(pairs.filter((_, n) => n !== i && n !== j)), setupKeys), null);
    }
  }
});

test("settings in any order, and unknown settings anywhere, read the same", () => {
  const next = random(3);
  const known = new Set(setupKeys.map((k) => k.key));
  const unknown = Array.from({ length: 128 }, (_, k) => k).filter((k) => !known.has(k));
  for (const { name, code } of corpus.accepted.filter((_, i) => i % 3 === 0)) {
    const pairs = pairsOf(decode(code, setupKeys));
    for (let i = pairs.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
    }
    for (let n = 1 + Math.floor(next() * 20); n > 0; n--) {
      const value = [0, 1, 127, 128, 99999, 2 ** 28 - 1][Math.floor(next() * 6)];
      pairs.splice(Math.floor(next() * (pairs.length + 1)), 0, [unknown[Math.floor(next() * unknown.length)], value]);
    }
    assert.deepEqual(decode(raw(pairs), setupKeys), decode(code, setupKeys), name);
  }
});

test("any setup survives a round trip", () => {
  const next = random(4);
  for (let n = 0; n < 500; n++) {
    const settings = {};
    for (const { property, type } of setupKeys) {
      settings[property] = type === "boolean" ? next() < 0.5
        : type === "tenths" ? Math.round(next() * 1000000) / 10
        : type === "coordinate" ? Math.round((next() * 360 - 180) * 100000) / 100000
        : [0, 1, Math.floor(next() * 128), Math.floor(next() * 2 ** 28)][Math.floor(next() * 4)];
    }
    assert.deepEqual(decode(encode(settings, setupKeys), setupKeys), settings);
  }
});

test("every 1.0 code fits the watch's settings box", () => {
  for (const { name, code } of corpus.accepted) assert.ok(code.length <= 250, name);
});
