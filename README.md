# walker-pro-site

The website for [Walker Pro](https://walker-pro.wwarby.com), a Garmin Connect IQ data field for walkers, hikers and
climbers, with the setup page that turns a screen design into a setup code for the app's settings.

A plain Jekyll site on GitHub Pages. Pushing or merging to `main` publishes nothing: the site changes only when it is
released (see Releasing), and only if every test passes. Pages, styles and scripts are plain HTML, CSS and JavaScript modules; Jekyll only builds one copy of each page per language.

| Path | What |
| --- | --- |
| `_layouts/home.html` | Home page |
| `_layouts/setup.html` | Setup page (the composer): pick a watch, a layout and every field, then copy the code |
| `_layouts/help.html` | Installing, adding the field to an activity (menu steps for every watch, from Garmin's manuals), applying a code |
| `_layouts/code.html` | Opened on a phone from the setup page's QR code or link: the code after `#c=`, a Copy button and the steps to apply it |
| `_layouts/base.html` | Every page's head (SEO and language tags), header, language menu and footer |
| `_data/i18n/<code>.yml` | Every word on the site, one file per language. `en.yml` is the master copy |
| `_data/languages.yml` | The languages, their address folders and which are switched on |
| `index.html`, `setup/`, `help/`, `code/`, `<lang>/...` | Stubs that build each page in each language (made by `scripts/i18n.py`) |
| `assets/js/watch.js` | Draws a Walker Pro screen as SVG, following the app's layout rules |
| `assets/js/colours.js` | The setup page's colours: the 64-colour palette (MIP watches), 16-bit colours (AMOLED), snapping any colour to what the watch shows, and the `<place>Colour` setting values (the app repo's `scripts/catalogue.py`) |
| `assets/js/setupcode.js` | Setup code encoder and decoder. Must match `scripts/setup_code.py` in the app repo |
| `assets/js/storage.js` | What the pages remember in the browser, guarded: many people's browsers block storage. Never use `localStorage` directly |
| `tests/` | The tests (see Tests). Never edit the frozen files in `tests/fixtures/` or loosen a test that reads them |
| `assets/js/usage.js` | Anonymous usage events and the analytics opt-out (see Usage analytics below) |
| `assets/data/`, `assets/icons/` | Field catalogue, watch list and field icons, exported from the app repo |
| `_data/catalogue.json`, `devices.json` | Links to the files in `assets/data/`, so the pages can list every field and watch themselves (home page) |
| `_includes/preloads.html` | What each page fetches early (see Speed) |
| `assets/img/social.jpg` | The picture shown when a link is shared, made from the hero by `node scripts/social-image.mjs` |
| `assets/js/vendor/qrcode.mjs` | QR code generator by Kazuhiko Arase, MIT licence, unchanged from npm `qrcode-generator` 2.0.4 |
| `assets/img/favicon*`, `favicon.ico` | Favicons with rounded corners, built from `assets/img/icon.svg` by `python3 scripts/favicons.py` (needs Chrome and Pillow); never edit them by hand |
| `assets/fonts/` | Plus Jakarta Sans (variable, Latin and Latin Extended), self-hosted, SIL Open Font License |

## Releasing

Once what should go live is on `main`, start the release, by hand:

```
gh api -X POST repos/wwarby/walker-pro-site/actions/workflows/site.yml/dispatches -f ref=main
```

or on GitHub, Actions > Release > Run workflow. `.github/workflows/site.yml` builds the site, runs every test below
against that very build, publishes it only if all of them pass, then goes through the live site as a new visitor would.
GitHub emails the repo's owner if it fails. GitHub Pages must stay on "Source: GitHub Actions": the old "deploy from a
branch" would put every push live untested.

## Tests

The watch app can only be set up here, so a fault on this site breaks an app people paid for. Run `scripts/test.sh`
before every push, and push only when it passes. Nothing on GitHub runs on a push, a merge or a timer; the tests run
there only as part of a release.

On this computer (`npm ci` and the browsers are fetched the first time):

```
scripts/test.sh                 # everything
scripts/test.sh unit            # seconds: no browsers
scripts/test.sh browser --project=iphone -g "colours"     # any Playwright options
scripts/test.sh live            # the live site
```

| Tests | What they hold down |
| --- | --- |
| `tests/setupcode`, `corpus`, `later-corpora`, `worstcase`, `colours` | Every code ever given out still means what it did, from the frozen files in `tests/fixtures/` (made by the app repo's `scripts/freeze_corpus.py` at each release and copied here) |
| `tests/watch-agreement` | The watch in the store shows what the site drew, for the corpus and thousands of random setups. `tests/watch.mjs` reads codes the way the watch does, written from the watch's source; it must never import the site's code. The newest `catalogue-<version>.json` stands for the watch app in the store, so a field, layout or setting it lacks fails here until the release that has it is live |
| `tests/drawing` | Every watch, layout and field draws without errors |
| `tests/fuzz` | Codes full of odd values (zero, at the limit, far past it) are read as the watch reads them and still draw |
| `tests/translations` | Every language has every phrase, with its placeholders and tags |
| `tests/built-site` | The built files: every link, script, picture and language is there, and every element the scripts look for, with nothing saying what wrote them |
| `contact-worker/*.test.mjs`, `test.mjs` | The contact form's Worker and usage counting |
| `tests/browser/setup.spec` | The setup page as people use it: every field, layout, watch and setting changes the code, the drawing, the link and the QR code alike; pasting, sharing, blocked storage and clipboard, accessibility |
| `tests/browser/pages.spec`, `languages.spec` | The code, help and home pages, and both halves of the setup journey in English, German and Japanese |
| `tests/browser/layout.spec` | Nothing is cut off, off the edge, too small to tap or covered (`fits.mjs`): every page from 320 to 3840 pixels wide, ten real screens with the menu and picker open, text at 200%, zoom at 400%, and each phone and tablet both ways up |
| `tests/browser/failures.spec` | Downloads that fail, hang or crawl, a missing script, no JavaScript, no styles: the page recovers, or says so |
| `tests/browser/contact.spec` | Every error the contact form can meet, without losing the message |
| `tests/browser/tab.spec` | Tab reaches everything and shows where it is; a screen set up by keyboard alone |
| `tests/browser/loading.spec`, `speed.spec` | Nothing moves or downloads twice as a page arrives; how heavy each page may be, and how long it may take on a slow phone (times count on GitHub, or here with `SPEED=1`) |
| `tests/old-browsers` | Setting up a watch in Chrome 113, Safari 16.4 and Firefox 112 (spring 2023). GitHub only: those browsers don't run on a new Mac. Keep its Playwright pinned, in step with the image in `site.yml` |
| `tests/browser/keyboard.spec` | The keyboard stays on the button just pressed, though the page redraws around it |
| `tests/browser/fit.spec` | In real fonts, no field's value or name leaves the screen, in any place on any shape of watch |

**Check each thing once.** Text is checked in English and German, which stand for the rest, with Japanese on the setup
journey and Hebrew (right to left) on the setup page; that every language has every phrase is checked without a browser.
Don't add a loop over every language, or a browser or device that would see nothing the others miss.

The behaviour tests run in Chrome, Firefox and Safari's engine (as an iPhone). An iPad, a small iPhone and one on its
side only check that pages fit them (`@device`), and an Android phone only the `@live` journeys. The `screens` project
holds the sweeps through every width (`@screens`): `--project=screens`. The built files
are served at the real address and every outside service is replaced, so a test never counts as a visit or sends an email. Any script error or request to
an unknown address fails the test.
Where only one Chromium is installed, `PW_CHROMIUM=/path/to/it` runs the phones in it and leaves Firefox to GitHub. `@exhaustive` tests run on the desktop only; `@live` ones also run on the live site.

A failing test means the change would break something for someone: fix the change, not the test.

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

Tests for the whole Worker and `assets/js/usage.js`, with Turnstile, Resend, D1 and the browser faked, are part of
`scripts/test.sh unit`. On `localhost` the page uses Turnstile's always-pass test key.

`npx wrangler deploy` needs `npx wrangler login` first (or a `CLOUDFLARE_API_TOKEN`). Without either, deploy
through the Cloudflare API: bundle with `npx wrangler deploy --dry-run --minify --outdir scratch/worker`, then
`PUT /accounts/{id}/workers/scripts/walker-pro-contact` with the bundle as `index.js` and metadata listing every binding
in `wrangler.jsonc` plus `"keep_bindings": ["secret_text"]`, so the two secrets survive.

## Usage analytics

Two kinds, both anonymous and cookie-free, both stopped by the help page's "Don't count my visits" link (`#privacy`,
which sets the `usage-analytics-opt-out` flag in the browser; `assets/js/help.js`, `analyticsOptedOut()` in `usage.js`).

- **Visits (central).** `_layouts/base.html` loads `https://i.wwarby.com/s.js` with `data-site="walker-pro-site"` in
  production builds only: William's usage analytics for every app and site (repo `wwarby/usage-analytics`). Events and properties are listed in `docs/analytics.md`. Query with that repo's
  `scripts/query.mjs recent walker-pro-site`.
- **Setups (this site's own D1),** below: the setup codes people take, decoded field by field.

Which watches, layouts and fields people choose, learnt from the setup codes they take. The watch app can't send
anything, but every setup code holds the whole screen, so the site counts the codes people copy or send.

- **What sends.** `assets/js/usage.js` `logUse(action, code, watch)`, called by the setup page (`composer.js`) and the
  code page (`code.js`). Actions: `copy` (either Copy code button), `link` (Copy link), `share` (phone share sheet),
  `send` (Send to phone, which shows the QR code) on the setup page; `open` (code page opened with a valid code) and
  `phone-copy` (its Copy button) on the code page. Each action is sent once per setup per page visit, with
  `navigator.sendBeacon` as `text/plain` (no CORS preflight), fire and forget, and only from the live host, so local
  previews and tests never count.
- **What receives.** `POST https://walker-pro-api.wwarby.com/event`, the `/event` route of the same Worker as the
  contact form (`contact-worker/src/event.js`). It accepts only the site's Origin, at most 30 events a minute per IP
  address (rate limiter `EVENT_LIMITER`; the address is only the limiter's key), bodies up to 2 KB and real setup codes.
  It decodes the code with the site's own `setupcode.js`, catalogue and watch list (bundled into the Worker), works out
  the layout as that watch draws it, and stores one row.
- **Where it lands.** D1 database `walker-pro-usage` (id `3fa201b4-374f-49fe-a415-8d838e45f62c`, western Europe),
  table `events`: time (UTC), action, page language, country (from Cloudflare), watch id, layout key, the code, the
  field key in each place the layout shows (JSON) and every decoded setting (JSON). The waypoint is never sent or stored:
  the pages send `anonymousCode()` (`setupcode.js`: waypoint set to 0, 0, written the one canonical way) and the Worker
  redacts and re-encodes it again, so a code, a share link and a code with stray spaces count as one setup. Schema: `contact-worker/migrations/`.
  No cookies, IP addresses, IDs or waypoints are stored, so the site needs no cookie banner.
- **Reading it.** Saved queries in `contact-worker/queries/`: `fields.sql` (most-picked fields), `fields-by-place.sql`,
  `layouts.sql`, `watches.sql`, `actions-by-day.sql`, `settings.sql` (progress bars, rings, graph, units, and icon or label per place) and
  `languages-countries.sql`. Run one with `npx wrangler d1 execute walker-pro-usage --remote --file
  contact-worker/queries/fields.sql` or paste it into the database's Console in the Cloudflare dashboard. Queries count `DISTINCT code`, so a setup copied many times
  counts once. Copies and sends show intent, not that the setup was kept on a watch.
- **Limits.** D1's free plan allows 100,000 row writes and 5 million row reads a day and 5 GB in all; each event is three
  row writes (the row and its two indexes) of well under 1 KB, so about 33,000 events a day fit.
- **Keep it in step.** The Worker bundles `assets/data/catalogue.json` and `devices.json`, so after an export from the
  app repo that adds fields, layouts or watches, redeploy the Worker. Until then a new watch is stored as `''` and a new
  field is left out of `fields` (it stays in `settings`).

## Updating from the app

When fields, icons or supported watches change in [walker-pro](https://github.com/wwarby/walker-pro), run this from the
app repo and commit the result here:

```
python3 scripts/export_site.py ../walker-pro-site
```

It brings the frozen `tests/fixtures/` files too, so freeze a release in the app repo before exporting. Then run
`scripts/test.sh unit` and redeploy the Worker (see Usage analytics), which bundles the field catalogue and
watch list.

The watch list is never edited here: which watches Walker Pro supports, and why the rest are left out, is decided
and documented in the app repo's README ("Which watches, and why").

**Setup codes in people's hands must keep working for ever.** Nothing goes live while a test
fails (see Tests): a failing test means the change would break codes people hold, never that the test is out of date. Any code this site has ever made opens here for editing
and works on every later watch. The rules for adding, retiring and changing settings are in the app repo's README
(Setup codes, "Codes are forever"). On this side: a decoded code is always a whole setup, settings it doesn't carry
at their `absent` value from the catalogue; and a new setting or id appears here only once the watch release that
reads it is live on the store.

## Languages

The site is in the Connect IQ Store's languages (one Portuguese, Brazilian): English at `/`, the others under `/de/`, `/fr/`, `/zh-hans/` and so
on. Each page carries a canonical link, `hreflang` links to every language plus `x-default`, and a translated title
and description; `sitemap.xml` lists every page in every language.
The watch app also speaks Arabic, Bulgarian, Estonian, Latvian, Lithuanian, Romanian, Turkish, Ukrainian and
Vietnamese, which the site left out in December 2026 (William's decision: those languages bring almost no buyers, and
the store can't show a listing in them). `404.html` sends their old addresses to the English page. Don't add a
language without sales data that shows it earns.

- **Changing English text:** edit `_data/i18n/en.yml` (page text) or the `t("key", "English")` call in the script,
  then run `python3 scripts/i18n.py`. It copies script and catalogue text into `en.yml`, makes any missing language
  pages, and lists the keys each language is missing or whose English has changed. Translate those in every
  `_data/i18n/<code>.yml`, then run `python3 scripts/i18n.py --mark-translated`. Until then, a missing key shows in
  English.
- **New text in a layout:** `{% include t.html k="section.name" %}`, or `ta.html` inside an HTML attribute, and add
  the key to `en.yml`.
- **Translations** keep the HTML tags, links and `{placeholders}` (the script checks). Garmin's own names (Connect IQ,
  Garmin Connect, Body Battery, fēnix), the layout names, the price ($1.99) and the watch's own words ("Setup
  applied", "Setup code not recognised") stay as they are. Garmin menu names on the help page
  follow Garmin's localised manuals where possible.
- **Adding a language:** add it to `_data/languages.yml`, add `_data/i18n/<code>.yml`, run `python3 scripts/i18n.py`.
- **YAML reads `no` as false:** quote language codes in front matter (Norwegian is `"no"`, its hreflang `nb`).
- **Right to left** (Hebrew): watch drawings, the setup slot map (`composer.js` uses physical sides) and setup codes
  stay `direction: ltr`. Use logical CSS (`margin-inline-start`, `text-align: start`), and never hide things with a
  large negative `left`, which widens right-to-left pages on phones.

Which language a visitor sees: one they picked in the language menu (kept in the browser for good), else on the
English pages the browser's language when its time zone is in a country that speaks it (no lookup, no wait), else the language of the country Cloudflare places their IP address in (from Cloudflare's public
`cdn-cgi/trace`, so the site needs no Cloudflare setup), else the first of their browser's languages the site has,
else English. The first guess is remembered, so the lookup happens once. Search engines are never redirected. Visitors in the US, UK, Ireland, Australia and New Zealand get English ahead of their
browser language, and storage reads are guarded. `404.html` has no detection script: GitHub Pages serves the English
404 for every path, so a redirect would loop; its language menu points to each language's home page.

## Search

- Titles (`title.*`, 60 letters at most) lead with what people type, such as "Garmin data field for walking and hiking";
  descriptions (`meta.*`) stay under 175. `tests/built-site` checks both in every language.
- The home page's HTML names every field, layout and watch, since most crawlers other than Google's run no scripts.
- `sitemap.xml` has no `lastmod`: it could only say when the site was last built, which search engines learn to ignore.

## Speed

Measured December 2026 on a slow phone (4G, a processor four times slower): first paint 0.6 s, setup page usable at 1.2 s,
nothing moving. What keeps it there:

- **Only the stylesheet comes before the first paint.** `_includes/preloads.html` then asks for the page's modules and data
  all at once. As plain `<link>` tags in the head these delayed the first paint by 0.4 s. Its module lists must match what the
  scripts import (`tests/built-site`).
- **The page's data** is fetched by that script into `window.pageData`, and `common.js` picks it up, or fetches it again if
  that failed. A `<link rel="preload" as="fetch">` is downloaded twice by Safari.
- **The setup page** hides its panels until `composer.js` has drawn them (`.composer.ready`): shown half-empty, they jumped
  (a layout shift of 0.6, where 0.1 is good). `tests/browser/loading.spec` holds every page to 0.02.
- **"Jakarta Stand-in"** (`site.css`) is Arial or Roboto scaled to Plus Jakarta Sans, so text keeps its place when the font arrives.
- **Dated notices** (`data-until`) are followed by `_includes/dated-note.html`, which shows them before the first paint.

## Local preview

```
bundle install && bundle exec jekyll serve      # http://localhost:4000
```

`scripts/build.sh` makes the production build in `_site/`, with the workarounds the `github-pages` gems need on a new Ruby
(Homebrew's): extra gems, a shim for `Object#tainted?`, and UTF-8 for Sass. Automated browsers should set `localStorage.lang` in an init
script, or the page redirects to a detected language.

## Checking changes

- **Screenshots:** scroll the page first: sections fade in with `data-reveal`, which needs an instant scroll.
- **Header:** the row must never overflow. Phones (760px and under) show the brand, main button and menu button, with
  the language menu at the foot of the open menu. An inline script after the header steps down while the row
  overflows: the short label (`nav.setupShort`), then hiding the button on phones, or a globe-only language menu
  between 761 and 1000px. That range is tight: check Greek after adding a nav item.
- **Setup page on phones:** `main.setup-main` must not clip overflow (it would clip the pinned watch's edge-to-edge
  bleed and, in Safari, the fixed code bar). Anything bleeding past `.wrap` there makes the page scroll sideways.
- **Help page menus:** verify against Garmin's webhelp manuals ("Customizing the Data Screens" for each watch); the
  page's `<title>` names the product.
- **Turnstile:** headless Chromium fails the invisible challenge. Headed Chromium under `xvfb-run`, with `page.route`
  serving the repo as https://walker-pro.wwarby.com, passes; `localhost` uses the always-pass test key.

## Disk hygiene

`scripts/clean.sh` lists the regenerable output this repo leaves on the Mac (Jekyll's `_site/` and caches, wrangler's
`.wrangler/`, `scratch/`); `--apply` deletes it and `--deep` adds `vendor/` and `node_modules` (the tests' too). It refuses while a
preview server or wrangler run from the repo is going. Temporary files go in the git-ignored `scratch/`, worktrees in
`.worktrees/`. Tests: `scripts/clean.test.sh`.

Photos: Adrià Sánchez Roqué and Grant Ritchie, on Unsplash (Unsplash License).
