// Usage events from the setup page and the code page: POST /event with a small JSON body, sent by
// assets/js/usage.js with navigator.sendBeacon as text/plain (so browsers send it without a CORS preflight).
// Body: { action, code, device, lang }. The Worker checks the setup code is a real one, decodes it with the site's
// own decoder and catalogue, and stores one row in the D1 table "events" (migrations/0001_events.sql): the action,
// the watch, the layout as that watch draws it, the field in each place the layout shows, and the decoded settings.
// Nothing that identifies a person is stored: no IP address, cookie or ID. The IP address is only the key of the
// rate limiter. Replies are 204 with no body, or 400, 403, 413 or 429; the page never reads them.
import catalogue from "../../assets/data/catalogue.json" with { type: "json" };
import devices from "../../assets/data/devices.json" with { type: "json" };
import { decode } from "../../assets/js/setupcode.js";
import { effectiveLayout } from "../../assets/js/watch.js";

// setup page: copy (either Copy code button), link (Copy link), share (the phone's share sheet), send (Send to
// phone, which shows the QR code); code page: open (opened with a valid code), phone-copy (its Copy button)
export const ACTIONS = new Set(["copy", "link", "share", "send", "open", "phone-copy"]);

export const MAX_BODY = 2048;
const DEVICE = /^[a-z0-9_]{1,40}$/;
const LANG = /^[a-z]{2,3}(-[a-z]{2,4})?$/;

const fieldKeys = new Map(catalogue.fields.map((f) => [f.id, f.key]));
const settingProperties = new Set(catalogue.setupKeys.map((k) => k.property));

// The places a layout shows, in the order the setup page lists them (slotTargets in assets/js/composer.js), each
// with the key of the field in it. Empty places are left out.
export function visibleFields(layout, settings) {
  const places = ["top"];
  for (const band of layout.bands) {
    for (const slot of band.slots) {
      places.push(`s${slot}`);
      if (band.kind === "small" && settingProperties.has(`t${slot}`)) places.push(`t${slot}`);
    }
  }
  places.push("bottom");
  const fields = {};
  for (const place of places) {
    const key = fieldKeys.get(settings[place]);
    if (key) fields[place] = key;
  }
  return fields;
}

// Turns a body into the row to store, or null when it isn't a usage event the pages send
export function parseEvent(text) {
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (!body || typeof body !== "object") return null;
  const { action, code, device = "", lang = "" } = body;
  if (!ACTIONS.has(action) || typeof code !== "string" || code.length > 300) return null;
  if (typeof device !== "string" || typeof lang !== "string") return null;
  const settings = decode(code, catalogue.setupKeys);
  if (!settings) return null;
  const watch = DEVICE.test(device) ? devices.find((d) => d.id === device) : undefined;
  // An unknown watch: the layout as chosen, since there is no screen width to make it give way
  const layout = effectiveLayout(catalogue, settings.layout, watch ? watch.width : Infinity);
  return {
    action,
    lang: LANG.test(lang) ? lang : "",
    device: watch ? watch.id : "",
    layout: layout.key,
    code: code.trim(),
    fields: visibleFields(layout, settings),
    settings,
  };
}

export async function handleEvent(request, env, reply) {
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (env.EVENT_LIMITER) {
    const { success } = await env.EVENT_LIMITER.limit({ key: ip || "unknown" });
    if (!success) return reply(429);
  }
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY) return reply(413);
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413);
  const event = parseEvent(text);
  if (!event) return reply(400);
  await env.DB.prepare(
    "INSERT INTO events (action, lang, country, device, layout, code, fields, settings) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      event.action,
      event.lang,
      request.cf?.country || "",
      event.device,
      event.layout,
      event.code,
      JSON.stringify(event.fields),
      JSON.stringify(event.settings),
    )
    .run();
  return reply(204);
}
