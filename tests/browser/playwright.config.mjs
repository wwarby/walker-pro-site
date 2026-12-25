// Browser tests: the built site in real browsers, as people use it. npm run browser (see README, Tests).
// LIVE=1 runs the @live tests against https://walker-pro.wwarby.com itself, after a deploy.
import { defineConfig, devices } from "@playwright/test";

const ci = !!process.env.CI;
// Each thing is checked once. Behaviour runs in the three browser engines; the other phones and the tablet only check
// that the pages fit them; tests that go through every field, watch or code run in one browser, and so do the sweeps
// through every width of screen ("screens"), which between them cover what Chromium would show on any one device
const once = /@exhaustive|@screens/;
// Where only one Chromium is installed (PW_CHROMIUM=/path/to/it), the phones are emulated in it and the other browsers are left to CI
const own = process.env.PW_CHROMIUM;
const phone = (name) => (own ? { ...devices[name], defaultBrowserType: "chromium" } : devices[name]);

export default defineConfig({
  testDir: ".",
  outputDir: "../../scratch/test-results",
  fullyParallel: true,
  forbidOnly: ci,
  // One retry on the live site only, where the network can fail; a flaky test here is a bug to fix
  retries: process.env.LIVE ? 2 : 0,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: ci ? [["list"], ["github"]] : [["dot"]],
  use: { baseURL: "https://walker-pro.wwarby.com", locale: "en-GB", timezoneId: "UTC", trace: "off", serviceWorkers: "block", screenshot: "only-on-failure", ...(own ? { launchOptions: { executablePath: own } } : {}) },
  // speed.spec has a browser and a machine to itself
  testIgnore: /speed\.spec/,
  projects: [
    { name: "desktop", grepInvert: /@screens|@device/, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "iphone", grepInvert: once, use: { ...phone("iPhone 15") } },
    ...(own ? [] : [{ name: "firefox", grepInvert: once, use: { ...devices["Desktop Firefox"], viewport: { width: 1100, height: 800 } } }]),
    // Chrome on a phone has the desktop's engine: a visitor's main path is enough
    { name: "android", grep: /@live/, use: { ...devices["Pixel 7"] } },
    { name: "ipad", grep: /@device/, use: { ...phone("iPad (gen 11)") } },
    { name: "small-iphone", grep: /@device/, use: { ...phone("iPhone SE") } },
    { name: "sideways-iphone", grep: /@device/, use: { ...phone("iPhone 15 landscape") } },
    { name: "screens", grep: /@screens/, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "speed", testIgnore: [], testMatch: /speed\.spec/ },
  ],
});
