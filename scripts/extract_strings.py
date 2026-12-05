#!/usr/bin/env python3
"""Writes assets/i18n/en.json from the data-i18n attributes in the pages, as the master list to translate.

    python3 scripts/extract_strings.py

Each key maps to the element's English HTML. A translation file (assets/i18n/<code>.json) has the same
keys; add its language to LANGUAGES in assets/js/i18n.js once it exists. Keys that appear on several pages
must have the same English everywhere.
"""
import json
import pathlib
import re
import sys
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class Extractor(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=False)
        self.text = text
        self.stack = []
        self.found = {}
        self.attrs = {}

    def position(self):
        line, col = self.getpos()
        return sum(len(l) for l in self.text.splitlines(True)[: line - 1]) + col

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        for pair in (a.get("data-i18n-attr") or "").split(";"):
            if ":" in pair:
                attr, key = pair.split(":", 1)
                self.attrs[key] = a.get(attr, "")
        if tag in VOID:
            return
        end = self.text.index(">", self.position()) + 1
        self.stack.append((tag, a.get("data-i18n"), end))

    def handle_endtag(self, tag):
        while self.stack:
            open_tag, key, start = self.stack.pop()
            if key:
                inner = self.text[start:self.position()].strip()
                inner = re.sub(r"\s+", " ", inner)
                if key in self.found and self.found[key] != inner:
                    print(f"Key {key} has different English on different pages", file=sys.stderr)
                self.found[key] = inner
            if open_tag == tag:
                break


def main():
    strings = {}
    for page in sorted(ROOT.glob("**/*.html")):
        parser = Extractor(page.read_text())
        parser.feed(parser.text)
        strings.update(parser.found)
        strings.update(parser.attrs)
    out = ROOT / "assets" / "i18n" / "en.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(dict(sorted(strings.items())), ensure_ascii=False, indent=1) + "\n")
    print(f"{len(strings)} strings written to {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
