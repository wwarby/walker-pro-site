// Browser tests: the built site in real browsers, as people use it. npm run browser (see README, Tests).
// LIVE=1 runs the @live tests against https://walker-pro.wwarby.com itself, after a deploy.
import { defineConfig, devices } from "@playwright/test";

const ci = !!process.env.CI;
// Tests that go through every field, watch or code run once, in one browser
const exhaustive = /@exhaustive/;
// Where only one Chromium is installed (PW_CHROMIUM=/path/to/it), the phones are emulated in it and Firefox is left to CI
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
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "iphone", grepInvert: exhaustive, use: { ...phone("iPhone 15") } },
    { name: "android", grepInvert: exhaustive, use: { ...devices["Pixel 7"] } },
    ...(own ? [] : [{ name: "firefox", grepInvert: exhaustive, use: { ...devices["Desktop Firefox"], viewport: { width: 1100, height: 800 } } }]),
  ],
});
