# walker-pro-site

The website for [Walker Pro](https://walker-pro.wwarby.com), a Garmin Connect IQ data field for walkers, hikers and
climbers, with the setup page that turns a screen design into a setup code for the app's settings.

Plain HTML, CSS and JavaScript modules, served by GitHub Pages from `main`. No build step.

| Path | What |
| --- | --- |
| `index.html` | Home page |
| `setup/` | Setup page (the composer): pick a watch, a layout and every field, then copy the code |
| `help/` | Installing, adding the field to an activity (menu steps for every watch, from Garmin's manuals), applying a code |
| `code/` | Opened on a phone from the setup page's QR code or link: the code after `#c=`, a Copy button and the steps to apply it. The code never leaves the browser |
| `assets/js/watch.js` | Draws a Walker Pro screen as SVG, following the app's layout rules |
| `assets/js/setupcode.js` | Setup code encoder and decoder. Must match `scripts/setup_code.py` in the app repo |
| `assets/data/`, `assets/icons/` | Field catalogue, watch list and field icons, exported from the app repo |
| `assets/i18n/` | Translations. `en.json` is generated; other languages are added once English is final |
| `assets/js/vendor/qrcode.mjs` | QR code generator by Kazuhiko Arase, MIT licence, unchanged from npm `qrcode-generator` 2.0.4 |
| `assets/fonts/` | Plus Jakarta Sans (variable, Latin and Latin Extended), self-hosted, SIL Open Font License |

## Updating from the app

When fields, icons or supported watches change in [walker-pro](https://github.com/wwarby/walker-pro), run this from the
app repo and commit the result here:

```
python3 scripts/export_site.py ../walker-pro-site
```

## Languages

English is written in the pages, on elements with `data-i18n` keys. `python3 scripts/extract_strings.py` writes
`assets/i18n/en.json`, the list to translate. Add a translated file as `assets/i18n/<code>.json` and its language to
`LANGUAGES` in `assets/js/i18n.js`. Visitors get, in order: the language they picked, the language of the country
their IP address is in (from Cloudflare's trace endpoint), their browser's language, or English.

## Local preview

```
python3 -m http.server 8000
```

Photos: Adrià Sánchez Roqué and Grant Ritchie, on Unsplash (Unsplash License).
