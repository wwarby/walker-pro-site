// Tests for the contact form Worker, with Turnstile and Resend faked: node --test test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { handleContact, LIMITS } from "./src/index.js";

const env = {
  TO_EMAIL: "walker-pro@wwarby.com",
  FROM_EMAIL: "Walker Pro website <walker-pro-site@wwarby.com>",
  ALLOWED_ORIGINS: "https://walker-pro.wwarby.com",
  TURNSTILE_HOSTNAMES: "walker-pro.wwarby.com",
  TURNSTILE_SECRET: "secret",
  RESEND_API_KEY: "re_test",
};

function fakes({ captcha = true, hostname = "walker-pro.wwarby.com", resendOk = true } = {}) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, init });
    if (url.includes("siteverify")) return Response.json({ success: captcha, hostname });
    return new Response(resendOk ? '{"id":"x"}' : '{"message":"no"}', { status: resendOk ? 200 : 422 });
  };
  return { calls, fetcher };
}

function request(fields = {}, files = []) {
  const form = new FormData();
  const all = { name: "Ann Walker", email: "ann@example.com", watch: "fēnix 7", message: "Hello\r\nthere", "cf-turnstile-response": "tok", ...fields };
  for (const [k, v] of Object.entries(all)) if (v != null) form.append(k, v);
  for (const f of files) form.append("attachment", f);
  return new Request("https://walker-pro-api.wwarby.com/contact", { method: "POST", body: form, headers: { Origin: "https://walker-pro.wwarby.com" } });
}

test("sends the message with attachments to Resend", async () => {
  const { calls, fetcher } = fakes();
  const png = new File([new Uint8Array([137, 80, 78, 71])], "screen shot.png", { type: "image/png" });
  const res = await handleContact(request({}, [png]), env, fetcher);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  const email = JSON.parse(calls[1].init.body);
  assert.deepEqual(email.to, ["walker-pro@wwarby.com"]);
  assert.equal(email.reply_to, "ann@example.com");
  assert.equal(email.subject, "Walker Pro: Ann Walker (fēnix 7)");
  assert.match(email.text, /Hello\nthere/);
  assert.deepEqual(email.attachments, [{ filename: "screen shot.png", content: "iVBORw==" }]);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "https://walker-pro.wwarby.com");
});

test("escapes HTML in the email", async () => {
  const { calls, fetcher } = fakes();
  await handleContact(request({ name: "<b>x</b>", message: "<script>alert(1)</script>" }), env, fetcher);
  const email = JSON.parse(calls[1].init.body);
  assert.ok(!email.html.includes("<script>"));
  assert.ok(email.html.includes("&lt;script&gt;"));
});

test("refuses a failed or foreign Turnstile token", async () => {
  for (const options of [{ captcha: false }, { hostname: "evil.example" }]) {
    const { calls, fetcher } = fakes(options);
    const res = await handleContact(request(), env, fetcher);
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error, "captcha");
    assert.equal(calls.length, 1);
  }
});

test("refuses missing or bad fields", async () => {
  for (const fields of [{ name: "" }, { email: "nope" }, { message: "  " }, { name: "x".repeat(LIMITS.name + 1) }]) {
    const { fetcher } = fakes();
    const res = await handleContact(request(fields), env, fetcher);
    assert.equal(res.status, 400, JSON.stringify(fields));
  }
});

test("refuses too many, too big or unexpected files", async () => {
  const small = () => new File(["a"], "a.txt");
  let res = await handleContact(request({}, Array.from({ length: LIMITS.files + 1 }, small)), env, fakes().fetcher);
  assert.equal(res.status, 413);
  res = await handleContact(request({}, [new File([new Uint8Array(LIMITS.totalBytes + 1)], "big.png")]), env, fakes().fetcher);
  assert.equal(res.status, 413);
  res = await handleContact(request({}, [new File(["MZ"], "setup.exe")]), env, fakes().fetcher);
  assert.equal(res.status, 400);
});

test("quietly drops honeypot submissions", async () => {
  const { calls, fetcher } = fakes();
  const res = await handleContact(request({ website: "http://spam" }), env, fetcher);
  assert.equal(res.status, 200);
  assert.equal(calls.length, 0);
});

test("reports a Resend failure", async () => {
  const res = await handleContact(request(), env, fakes({ resendOk: false }).fetcher);
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error, "failed");
});

test("only answers POST /contact from the site", async () => {
  assert.equal((await worker.fetch(new Request("https://walker-pro-api.wwarby.com/"), env)).status, 404);
  const pre = await worker.fetch(new Request("https://walker-pro-api.wwarby.com/contact", { method: "OPTIONS", headers: { Origin: "https://walker-pro.wwarby.com" } }), env);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("Access-Control-Allow-Origin"), "https://walker-pro.wwarby.com");
  const other = await worker.fetch(new Request("https://walker-pro-api.wwarby.com/contact", { method: "POST", headers: { Origin: "https://evil.example" }, body: "x" }), env);
  assert.equal(other.status, 403);
  assert.equal(other.headers.get("Access-Control-Allow-Origin"), null);
});

test("refuses a message sent too often, too big or damaged, before anything else is asked", async () => {
  const { calls, fetcher } = fakes();
  const refusal = async (req, more = {}) => { const res = await handleContact(req, { ...env, ...more }, fetcher); return [res.status, (await res.json()).error]; };
  const asked = [];
  const LIMITER = { limit: async ({ key }) => { asked.push(key); return { success: false }; } };
  assert.deepEqual(await refusal(request(), { LIMITER }), [429, "rate"]);
  assert.deepEqual(asked, ["unknown"]);
  const big = new Request("https://walker-pro-api.wwarby.com/contact", { method: "POST", body: "x", headers: { "Content-Length": String(LIMITS.totalBytes * 2) } });
  assert.deepEqual(await refusal(big), [413, "too_big"]);
  const damaged = new Request("https://walker-pro-api.wwarby.com/contact", { method: "POST", body: "x", headers: { "Content-Type": "text/plain" } });
  assert.deepEqual(await refusal(damaged), [400, "invalid"]);
  assert.equal(calls.length, 0);
});
