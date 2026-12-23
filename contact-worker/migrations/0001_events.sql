-- Usage events from the website's setup and code pages (src/event.js). One row per press, no personal data.
CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')), -- UTC
  action TEXT NOT NULL,   -- copy, link, share, send (setup page); open, phone-copy (code page)
  lang TEXT NOT NULL,     -- the page's language code, as in _data/languages.yml
  country TEXT NOT NULL,  -- two-letter country Cloudflare places the visitor in, or ''
  device TEXT NOT NULL,   -- watch id from assets/data/devices.json, or '' when unknown
  layout TEXT NOT NULL,   -- catalogue layout key, as that watch draws it (a layout too wide gives way to its fallback)
  code TEXT NOT NULL,     -- the setup code itself
  fields TEXT NOT NULL,   -- JSON object: place shown (top, s1..s13, t6..t9, bottom) -> catalogue field key
  settings TEXT NOT NULL  -- JSON object: every decoded setting, raw numbers as in the catalogue
);
CREATE INDEX events_at ON events (at);
CREATE INDEX events_action ON events (action);
