#!/usr/bin/env python3
"""Lists every English string on the site in assets/i18n/en.json, and says what each translation is missing.

    python3 scripts/extract_strings.py                    # write en.json, then show what needs translating
    python3 scripts/extract_strings.py --mark-translated  # once every language is updated for new English:
                                                          # record the English they now match

Strings come from three places, all keyed the same way in every assets/i18n/<code>.json:
  - the pages: elements with data-i18n="key" (their inner HTML) and data-i18n-attr="attr:key;attr:key"
  - the scripts: t("key", "English") calls in assets/js (the English must be one double-quoted string)
  - the field catalogue, assets/data/catalogue.json: field.<KEY>, group.<slug>, layout.<KEY>, progress.<KEY>,
    graph.<KEY>, bar.<property>, target.<property>

scripts/translated-from.json holds the English the translations were last made from. A key whose English has
changed since then is listed as changed, so it gets translated again. Keys that appear on several pages must have
the same English everywhere.
"""
import json
import pathlib
import re
import sys
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
I18N = ROOT / "assets" / "i18n"
BASELINE = ROOT / "scripts" / "translated-from.json"
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class Extractor(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=False)
        self.text = text
        self.offsets = [0]
        for line in text.splitlines(True):
            self.offsets.append(self.offsets[-1] + len(line))
        self.stack = []
        self.found = {}

    def position(self):
        line, col = self.getpos()
        return self.offsets[line - 1] + col

    def add(self, key, value):
        if key in self.found and self.found[key] != value:
            print(f"Key {key} has different English in different places", file=sys.stderr)
        self.found[key] = value

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        for pair in (a.get("data-i18n-attr") or "").split(";"):
            if ":" in pair:
                attr, key = pair.split(":", 1)
                self.add(key, a.get(attr, ""))
        if tag in VOID:
            return
        end = self.text.index(">", self.position()) + 1
        self.stack.append((tag, a.get("data-i18n"), end))

    def handle_endtag(self, tag):
        while self.stack:
            open_tag, key, start = self.stack.pop()
            if key:
                inner = self.text[start:self.position()].strip()
                self.add(key, re.sub(r"\s+", " ", inner))
            if open_tag == tag:
                break


def slug(text):
    return re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", text.lower()))


def script_strings(found):
    call = re.compile(r'\bt\(\s*"([\w.\-]+)",\s*"((?:[^"\\]|\\.)*)"', re.S)
    for script in sorted((ROOT / "assets" / "js").glob("*.js")):
        for key, english in call.findall(script.read_text()):
            english = json.loads(f'"{english}"')
            if key in found and found[key] != english:
                print(f"Key {key} has different English in different places", file=sys.stderr)
            found[key] = english


def catalogue_strings(found):
    catalogue = json.loads((ROOT / "assets" / "data" / "catalogue.json").read_text())
    for field in catalogue["fields"]:
        found[f"field.{field['key']}"] = field["name"]
        found[f"group.{slug(field['group'])}"] = field["group"]
    for kind, items in (("layout", "layouts"), ("progress", "progress"), ("graph", "graphs")):
        for item in catalogue[items]:
            found[f"{kind}.{item['key']}"] = item["name"]
    for kind, items in (("bar", "progressBars"), ("target", "targets")):
        for item in catalogue[items]:
            found[f"{kind}.{item['property']}"] = item["name"]


def english():
    found = {}
    for page in sorted(ROOT.glob("**/*.html")):
        if any(part.startswith(".") or part in ("scratch", "node_modules") for part in page.relative_to(ROOT).parts):
            continue
        parser = Extractor(page.read_text())
        parser.feed(parser.text)
        for key, value in parser.found.items():
            if key in found and found[key] != value:
                print(f"Key {key} has different English on different pages", file=sys.stderr)
            found[key] = value
    script_strings(found)
    catalogue_strings(found)
    return dict(sorted(found.items()))


def status(strings):
    baseline = json.loads(BASELINE.read_text()) if BASELINE.exists() else {}
    changed = sorted(k for k in strings if k in baseline and baseline[k] != strings[k])
    if changed:
        print(f"{len(changed)} keys have new English since the translations were made: {', '.join(changed)}")
    all_ok = True
    for path in sorted(I18N.glob("*.json")):
        if path.stem == "en":
            continue
        have = json.loads(path.read_text())
        missing = sorted(k for k in strings if k not in have)
        extra = sorted(k for k in have if k not in strings)
        broken = sorted(k for k in strings if k in have and tags(have[k]) != tags(strings[k]))
        placeholders = sorted(k for k in strings if k in have and holes(have[k]) != holes(strings[k]))
        notes = []
        if missing:
            notes.append(f"{len(missing)} missing ({', '.join(missing[:8])}{'...' if len(missing) > 8 else ''})")
        if extra:
            notes.append(f"{len(extra)} no longer used ({', '.join(extra[:8])}{'...' if len(extra) > 8 else ''})")
        if broken:
            notes.append(f"different HTML tags or links in {', '.join(broken)}")
        if placeholders:
            notes.append(f"different {{placeholders}} in {', '.join(placeholders)}")
        if notes:
            all_ok = False
            print(f"{path.stem}: " + "; ".join(notes))
    if all_ok and not changed:
        print("Every language is up to date.")
    return all_ok


def tags(html):
    """The tags and link targets in a string, which a translation must keep."""
    return sorted(re.findall(r"<(/?\w+)|href=\"([^\"]*)\"|id=\"([^\"]*)\"", html))


def holes(text):
    return sorted(re.findall(r"\{\w+\}", text))


def main():
    strings = english()
    out = I18N / "en.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(strings, ensure_ascii=False, indent=1) + "\n")
    print(f"{len(strings)} strings written to {out.relative_to(ROOT)}")
    ok = status(strings)
    if "--mark-translated" in sys.argv:
        if not ok:
            print("Not marked: every language needs every key, with the same tags and placeholders.", file=sys.stderr)
            sys.exit(1)
        BASELINE.write_text(json.dumps(strings, ensure_ascii=False, indent=1) + "\n")
        print(f"Recorded the English in {BASELINE.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
