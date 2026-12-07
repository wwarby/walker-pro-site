#!/usr/bin/env python3
"""Keeps the site's languages in step. Run it after changing any English text, the scripts or the field catalogue.

    python3 scripts/i18n.py                     # sync en.yml, make missing language pages, list what needs translating
    python3 scripts/i18n.py --mark-translated   # once every language is updated: record the English they match

Where the English lives:
  - the pages' text is in _data/i18n/en.yml: edit it there. The layouts use it as {% include t.html k="key" %}
    (or ta.html inside an HTML attribute).
  - the scripts' text is in t("key", "English") calls in assets/js (one double-quoted string). This script copies
    it into en.yml, so translators see it.
  - field, layout and progress bar names come from assets/data/catalogue.json, copied in the same way as
    field.<KEY>, group.<slug>, layout.<KEY>, progress.<KEY>, graph.<KEY>, bar.<property> and target.<property>.

Every other language is _data/i18n/<code>.yml with the same keys. A key a language doesn't have yet shows in
English. scripts/translated-from.json holds the English the translations were made from, so a key whose English
has changed since is listed as changed. Translations must keep the HTML tags, links and {placeholders}.

Pages: each page is built once per language from _layouts/<page>.html. English pages are index.html, setup/,
help/ and code/ at the root; this script writes the same small stubs under <slug>/ for every language in
_data/languages.yml.
"""
import json
import pathlib
import re
import sys

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
I18N = ROOT / "_data" / "i18n"
EN = I18N / "en.yml"
BASELINE = ROOT / "scripts" / "translated-from.json"
PAGES = [  # key, path after the language, layout
    ("home", "", "home"),
    ("setup", "setup/", "setup"),
    ("help", "help/", "help"),
    ("code", "code/", "code"),
]
NOINDEX = {"code"}

HEADER = """# Walker Pro website text: {name}.
# One string per key, the same keys as en.yml. Keep the HTML tags, the links and the {{placeholders}} as they are.
# Garmin's own names (Connect IQ, Garmin Connect, Body Battery, fēnix...) and the layout names stay in English.
"""
EN_HEADER = """# Walker Pro website text: English, the master copy. Edit the page text here.
# Keys from the scripts (t("key", "English") in assets/js) and the field catalogue are copied in by
# scripts/i18n.py: change those at their source. Every other language file mirrors these keys.
# Text may hold <strong>, <a>, <br>, <kbd>, <span> tags; {placeholders} are filled in by the scripts.
"""


def load(path):
    return yaml.safe_load(path.read_text()) or {} if path.exists() else {}


def quote(text):
    return json.dumps(text, ensure_ascii=False)


def dump(path, strings, header):
    lines = [header]
    for key in sorted(strings):
        k = key if re.fullmatch(r"[A-Za-z][\w.\-]*", key) else quote(key)
        lines.append(f"{k}: {quote(strings[key])}")
    path.write_text("\n".join(lines) + "\n")


def slug(text):
    return re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", text.lower()))


def script_strings():
    found = {}
    call = re.compile(r'\bt\(\s*"([\w.\-]+)",\s*"((?:[^"\\]|\\.)*)"', re.S)
    for script in sorted((ROOT / "assets" / "js").glob("*.js")):
        for key, english in call.findall(script.read_text()):
            english = json.loads(f'"{english}"')
            if key in found and found[key] != english:
                print(f"{key} has different English in different scripts", file=sys.stderr)
            found[key] = english
    return found


def catalogue_strings():
    catalogue = json.loads((ROOT / "assets" / "data" / "catalogue.json").read_text())
    found = {}
    for field in catalogue["fields"]:
        found[f"field.{field['key']}"] = field["name"]
        found[f"group.{slug(field['group'])}"] = field["group"]
    for kind, items in (("layout", "layouts"), ("progress", "progress"), ("graph", "graphs")):
        for item in catalogue[items]:
            found[f"{kind}.{item['key']}"] = item["name"]
    for kind, items in (("bar", "progressBars"), ("target", "targets")):
        for item in catalogue[items]:
            found[f"{kind}.{item['property']}"] = item["name"]
    return found


def template_keys():
    keys = set()
    for path in list(ROOT.glob("_layouts/*.html")) + list(ROOT.glob("_includes/*.html")) + [ROOT / "404.html"]:
        keys.update(re.findall(r"""include ta?\.html k=["']([\w.\-]+)["']""", path.read_text()))
    return keys


def sync_english():
    english = load(EN)
    generated = {**script_strings(), **catalogue_strings()}
    for key, value in generated.items():
        if key in english and english[key] != value:
            print(f"en.yml: {key} updated from its source")
        english[key] = value
    missing = sorted(template_keys() - set(english))
    for key in missing:
        print(f"en.yml has no {key}, which a layout uses: add it", file=sys.stderr)
    dump(EN, english, EN_HEADER)
    return english


def languages():
    return yaml.safe_load((ROOT / "_data" / "languages.yml").read_text())


def make_pages():
    made = 0
    for lang in languages():
        if not lang.get("slug"):
            continue
        for key, suffix, layout in PAGES:
            path = ROOT / lang["slug"] / suffix / "index.html"
            text = f"---\nlayout: {layout}\nlang: \"{lang['code']}\"\nkey: {key}\npath_suffix: \"{suffix}\"\n"
            if key in NOINDEX:
                text += "noindex: true\n"
            text += "---\n"
            if not path.exists() or path.read_text() != text:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(text)
                made += 1
    if made:
        print(f"Wrote {made} language pages")


def tags(html):
    """The tags, links and ids in a string, which a translation must keep."""
    return sorted(re.findall(r"<(/?\w+)|href=\"([^\"]*)\"|id=\"([^\"]*)\"|class=\"([^\"]*)\"", html))


def holes(text):
    return sorted(re.findall(r"\{\w+\}", text))


def status(english):
    baseline = json.loads(BASELINE.read_text()) if BASELINE.exists() else {}
    changed = sorted(k for k in english if baseline and k in baseline and baseline[k] != english[k])
    new = sorted(k for k in english if baseline and k not in baseline)
    if changed:
        print(f"{len(changed)} keys have new English since the translations were made: {', '.join(changed)}")
    if new:
        print(f"{len(new)} keys are new since the translations were made: {', '.join(new)}")
    complete = True
    for lang in languages():
        code = lang["code"]
        if code == "en":
            continue
        path = I18N / f"{code}.yml"
        if not path.exists():
            print(f"{code}: no _data/i18n/{code}.yml yet")
            complete = False
            continue
        have = load(path)
        missing = sorted(k for k in english if k not in have)
        extra = sorted(k for k in have if k not in english)
        broken = sorted(k for k in english if k in have and tags(have[k]) != tags(english[k]))
        holed = sorted(k for k in english if k in have and holes(have[k]) != holes(english[k]))
        notes = []
        if missing:
            notes.append(f"{len(missing)} missing ({', '.join(missing[:6])}{'...' if len(missing) > 6 else ''})")
        if extra:
            notes.append(f"{len(extra)} no longer used ({', '.join(extra[:6])}{'...' if len(extra) > 6 else ''})")
        if broken:
            notes.append(f"different tags or links in {', '.join(broken)}")
        if holed:
            notes.append(f"different {{placeholders}} in {', '.join(holed)}")
        if notes:
            complete = False
            print(f"{code}: " + "; ".join(notes))
    if complete and not changed and not new:
        print("Every language is up to date.")
    return complete


def main():
    english = sync_english()
    make_pages()
    complete = status(english)
    if "--mark-translated" in sys.argv:
        if not complete:
            print("Not marked: every language needs every key, with the same tags and placeholders.", file=sys.stderr)
            sys.exit(1)
        BASELINE.write_text(json.dumps(dict(sorted(english.items())), ensure_ascii=False, indent=1) + "\n")
        print(f"Recorded the English in {BASELINE.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
