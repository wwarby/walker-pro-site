// Help page contact form. It posts to the contact Worker (contact-worker/ in this repo), which checks the
// Cloudflare Turnstile token and emails the message and attachments to William. Turnstile runs invisibly: it is
// rendered with execution "execute" and only runs when the visitor presses Send.
import { loadDevices, pageReady, ready } from "./common.js";
import { recall } from "./storage.js";

const ENDPOINT = "https://walker-pro-api.wwarby.com/contact";
const SITE_KEY = "0x4AAAAAAGjI1ESOk5srxPzZ";
// Cloudflare's test key, which always passes, for previews on this computer (the real key only works on the site)
const TEST_SITE_KEY = "1x00000000000000000000AA";
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONS = /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?|mp4|mov|m4v|webm|pdf|txt|log|csv|json|fit|gpx|tcx|zip)$/i;
const DEVICE_KEY = "walkerpro.device";

const form = document.querySelector("#contact-form");
const sent = document.querySelector("#contact-sent");
const errorBox = document.querySelector("#contact-error");
const sendButton = document.querySelector("#contact-send");
const fileInput = document.querySelector("#contact-files");
const fileList = document.querySelector("#contact-file-list");
const drop = form.querySelector(".drop");
const watchSelect = document.querySelector("#contact-watch");
const messages = document.querySelector("#contact-messages");
const say = (key) => messages.querySelector(`[data-error="${key}"], [data-msg="${key}"]`)?.textContent || key;

let files = [];
let widgetId = null;
let pendingToken = null;

// Watches, grouped by series as on the rest of the page; the one picked above (or on the setup page) is preselected
const escape = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
function listWatches(devices) {
  const sorted = [...devices].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true, sensitivity: "base" }));
  const groups = new Map();
  for (const d of sorted) {
    const key = d.name.split(" ")[0];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(d);
  }
  const option = (d) => `<option value="${escape(d.name)}" data-id="${d.id}">${escape(d.name)}</option>`;
  watchSelect.options[0].insertAdjacentHTML(
    "afterend",
    [...groups].map(([key, list]) => (list.length > 1 ? `<optgroup label="${escape(key)}">${list.map(option).join("")}</optgroup>` : option(list[0]))).join(""),
  );
  preselect(document.querySelector("#help-device")?.value || recall(DEVICE_KEY));
}
function preselect(id) {
  const match = id && watchSelect.querySelector(`option[data-id="${CSS.escape(id)}"]`);
  if (match && !watchSelect.dataset.touched) watchSelect.value = match.value;
}
// The form doesn't wait for the list, and sends without it: "not listed" is a choice
ready.then(loadDevices).then(listWatches, () => {});
watchSelect.addEventListener("change", () => (watchSelect.dataset.touched = "1"));
document.querySelector("#help-device")?.addEventListener("change", (event) => preselect(event.target.value));

// Attachments: chosen with the button or dropped on it, listed with a Remove button each
function formatSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function renderFiles() {
  fileList.innerHTML = "";
  files.forEach((file, index) => {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = file.name;
    const size = document.createElement("span");
    size.className = "size";
    size.textContent = formatSize(file.size);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.setAttribute("aria-label", `${say("remove")} ${file.name}`);
    remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    remove.addEventListener("click", () => {
      files.splice(index, 1);
      renderFiles();
      fileInput.focus();
    });
    li.append(name, size, remove);
    fileList.append(li);
  });
  fileList.hidden = files.length === 0;
}

function addFiles(list) {
  const incoming = [...list].filter((f) => !files.some((g) => g.name === f.name && g.size === f.size));
  if (incoming.some((f) => !EXTENSIONS.test(f.name))) return showError("type");
  const next = [...files, ...incoming];
  if (next.length > MAX_FILES || next.reduce((sum, f) => sum + f.size, 0) > MAX_BYTES) return showError("too_big");
  hideError();
  files = next;
  renderFiles();
}

fileInput.addEventListener("change", () => {
  addFiles(fileInput.files);
  fileInput.value = "";
});
for (const type of ["dragenter", "dragover"]) {
  drop.addEventListener(type, (event) => {
    event.preventDefault();
    drop.classList.add("over");
  });
}
for (const type of ["dragleave", "drop"]) drop.addEventListener(type, () => drop.classList.remove("over"));
drop.addEventListener("drop", (event) => {
  event.preventDefault();
  addFiles(event.dataTransfer.files);
});
renderFiles();

// A field marked as missing is cleared as soon as it's filled in
form.addEventListener("input", (event) => {
  if (event.target.matches("[aria-invalid]") && event.target.value.trim()) event.target.removeAttribute("aria-invalid");
});

// Errors
function showError(key) {
  errorBox.textContent = say(key);
  errorBox.hidden = false;
}
function hideError() {
  errorBox.hidden = true;
}

// Turnstile: the script loads when the visitor first reaches or touches the form, so the rest of the page
// doesn't wait for it
let turnstileReady = null;
function loadTurnstile() {
  turnstileReady ??= new Promise((resolve, reject) => {
    window.onWalkerTurnstile = resolve;
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onWalkerTurnstile";
    script.async = true;
    script.onerror = () => {
      turnstileReady = null;
      reject(new Error("turnstile"));
    };
    document.head.append(script);
  }).then(() => {
    widgetId = window.turnstile.render("#contact-turnstile", {
      sitekey: LOCAL ? TEST_SITE_KEY : SITE_KEY,
      action: "contact",
      execution: "execute",
      appearance: "interaction-only",
      language: document.documentElement.lang || "auto",
      callback: (token) => pendingToken?.resolve(token),
      "error-callback": () => {
        pendingToken?.reject(new Error("captcha"));
        return true;
      },
      "expired-callback": () => window.turnstile.reset(widgetId),
    });
  });
  return turnstileReady;
}
new IntersectionObserver((entries, observer) => {
  if (entries.some((e) => e.isIntersecting)) {
    loadTurnstile().catch(() => {});
    observer.disconnect();
  }
}, { rootMargin: "400px" }).observe(form);
form.addEventListener("focusin", () => loadTurnstile().catch(() => {}), { once: true });

async function getToken() {
  await loadTurnstile();
  const existing = window.turnstile.getResponse(widgetId);
  if (existing && !window.turnstile.isExpired(widgetId)) return existing;
  return new Promise((resolve, reject) => {
    pendingToken = { resolve, reject };
    window.turnstile.execute("#contact-turnstile");
  }).finally(() => (pendingToken = null));
}

// Sending
function setBusy(busy) {
  sendButton.disabled = busy;
  sendButton.classList.toggle("busy", busy);
  sendButton.querySelector("span").textContent = busy ? say("sending") : sendButton.dataset.label;
}
sendButton.dataset.label = sendButton.querySelector("span").textContent;

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideError();
  const data = new FormData(form);
  const name = String(data.get("name") || "").trim();
  const email = String(data.get("email") || "").trim();
  const message = String(data.get("message") || "").trim();
  for (const field of form.querySelectorAll("[required]")) field.toggleAttribute("aria-invalid", !field.value.trim());
  if (!name || !email || !message) {
    showError("required");
    form.querySelector("[aria-invalid]")?.focus();
    return;
  }
  const emailField = form.querySelector("#contact-email");
  if (!emailField.checkValidity()) {
    emailField.setAttribute("aria-invalid", "true");
    showError("email");
    emailField.focus();
    return;
  }

  setBusy(true);
  try {
    let token;
    try {
      token = await getToken();
    } catch {
      showError("captcha");
      return;
    }
    data.set("cf-turnstile-response", token);
    data.set("page", location.href);
    for (const file of files) data.append("attachment", file, file.name);
    let response;
    try {
      response = await fetch(ENDPOINT, { method: "POST", body: data });
    } catch {
      showError("offline");
      return;
    }
    const result = await response.json().catch(() => ({ ok: false, error: "failed" }));
    if (!result.ok) {
      showError(["captcha", "too_big", "rate", "invalid"].includes(result.error) ? (result.error === "invalid" ? "required" : result.error) : "failed");
      return;
    }
    form.reset();
    files = [];
    renderFiles();
    form.hidden = true;
    sent.hidden = false;
    sent.focus();
  } finally {
    setBusy(false);
    if (widgetId != null) window.turnstile.reset(widgetId);
  }
});

document.querySelector("#contact-again").addEventListener("click", () => {
  sent.hidden = true;
  form.hidden = false;
  form.querySelector("#contact-message").focus();
});

// The button starts off disabled: pressed before this script had run, the browser would put the message in the address
sendButton.disabled = false;
pageReady();
