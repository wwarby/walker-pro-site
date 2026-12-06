# walker-pro-site

The website for [Walker Pro](https://walker-pro.wwarby.com), a Garmin Connect IQ data field for walkers, hikers and
climbers, with the setup page that turns a screen design into a setup code for the app's settings.

A plain Jekyll site that GitHub Pages builds on every push to `main`, the same setup as the Rainbow Yatzy site. Pages,
styles and scripts are plain HTML, CSS and JavaScript modules; Jekyll only builds one copy of each page per language.

| Path | What |
| --- | --- |
| `_layouts/home.html` | Home page |
| `_layouts/setup.html` | Setup page (the composer): pick a watch, a layout and every field, then copy the code |
| `_layouts/help.html` | Installing, adding the field to an activity (menu steps for every watch, from Garmin's manuals), applying a code |
| `_layouts/code.html` | Opened on a phone from the setup page's QR code or link: the code after `#c=`, a Copy button and the steps to apply it. The code never leaves the browser |
| `_layouts/base.html` | Every page's head (SEO and language tags), header, language menu and footer |
| `_data/i18n/<code>.yml` | Every word on the site, one file per language. `en.yml` is the master copy |
| `_data/languages.yml` | The languages, their address folders and which are switched on |
| `index.html`, `setup/`, `help/`, `code/`, `<lang>/...` | Stubs that build each page in each language (made by `scripts/i18n.py`) |
| `assets/js/watch.js` | Draws a Walker Pro screen as SVG, following the app's layout rules |
| `assets/js/setupcode.js` | Setup code encoder and decoder. Must match `scripts/setup_code.py` in the app repo |
| `assets/data/`, `assets/icons/` | Field catalogue, watch list and field icons, exported from the app repo |
| `assets/js/vendor/qrcode.mjs` | QR code generator by Kazuhiko Arase, MIT licence, unchanged from npm `qrcode-generator` 2.0.4 |
| `assets/fonts/` | Plus Jakarta Sans (variable, Latin and Latin Extended), self-hosted, SIL Open Font License |

## Contact form

The **Get in touch** form on the help page (`assets/js/contact.js`) posts to a Cloudflare Worker in
`contact-worker/`, served at `https://walker-pro-api.wwarby.com/contact`. The Worker checks the form's Cloudflare
Turnstile token (invisible, run when Send is pressed), then emails the message and up to 5 attachments (10 MB in all) to
walker-pro@wwarby.com through Resend, with the sender's address as Reply-To. It also has a honeypot field and allows 5
messages a minute per IP address. The site never sends people to GitHub.

It is deployed as the Worker `walker-pro-contact` on William's Cloudflare account, with an invisible Turnstile widget
("Walker Pro contact form", hostname `walker-pro.wwarby.com`) whose site key is `SITE_KEY` in `assets/js/contact.js`.
To change it, run `npx wrangler deploy` in `contact-worker/`. Its two secrets stay set between deploys; replace them with
`npx wrangler secret put TURNSTILE_SECRET` (the widget's secret key) or `npx wrangler secret put RESEND_API_KEY` (a Resend
key with sending access for wwarby.com).

Tests, with Turnstile and Resend faked: `node --test contact-worker/test.mjs`. On `localhost` the page uses Turnstile's
always-pass test key.

## Updating from the app

When fields, icons or supported watches change in [walker-pro](https://github.com/wwarby/walker-pro), run this from the
app repo and commit the result here:

```
python3 scripts/export_site.py ../walker-pro-site
```

## Languages

The site is in every language the watch app is: English at `/`, the others under `/de/`, `/fr/`, `/zh-hans/` and so
on. Each page carries a canonical link, `hreflang` links to every language plus `x-default`, and a translated title
and description; `sitemap.xml` lists every page in every language.

- **Changing English text:** edit `_data/i18n/en.yml` (page text) or the `t("key", "English")` call in the script,
  then run `python3 scripts/i18n.py`. It copies script and catalogue text into `en.yml`, makes any missing language
  pages, and lists the keys each language is missing or whose English has changed. Translate those in every
  `_data/i18n/<code>.yml`, then run `python3 scripts/i18n.py --mark-translated`. Until then, a missing key shows in
  English.
- **New text in a layout:** `{% include t.html k="section.name" %}`, or `ta.html` inside an HTML attribute, and add
  the key to `en.yml`.
- **Translations** keep the HTML tags, links and `{placeholders}` (the script checks). Garmin's own names (Connect IQ,
  Garmin Connect, Body Battery, fēnix) and the layout names stay as they are. Garmin menu names on the help page
  follow Garmin's localised manuals where possible.
- **Adding a language:** add it to `_data/languages.yml`, add `_data/i18n/<code>.yml`, run `python3 scripts/i18n.py`.

Which language a visitor sees: one they picked in the language menu (kept in the browser for good), else on the
English pages the language of the country Cloudflare places their IP address in (from Cloudflare's public
`cdn-cgi/trace`, so the site needs no Cloudflare setup), else the first of their browser's languages the site has,
else English. The first guess is remembered, so the lookup happens once. Search engines are never redirected.

## Local preview

```
bundle install && bundle exec jekyll serve      # http://localhost:4000
```

Photos: Adrià Sánchez Roqué and Grant Ritchie, on Unsplash (Unsplash License).
