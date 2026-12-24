// Browser tests: the built site in real browsers, as people use it. npm run browser (see README, Tests).
// LIVE=1 runs the @live tests against https://walker-pro.wwarby.com itself, after a deploy.
import { defineConfig, devices } from "@playwright/test";

const ci = !!process.env.CI;
// Tests that go through every field, watch or code run once, in one browser. Every size of screen in every language is a
// project of its own, "screens": a quarter of an hour's work, which GitHub splits between machines
const once = /@exhaustive|@screens/;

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
  use: { baseURL: "https://walker-pro.wwarby.com", locale: "en-GB", timezoneId: "UTC", trace: "off", serviceWorkers: "block", screenshot: "only-on-failure" },
  // speed.spec has a browser and a machine to itself
  testIgnore: /speed\.spec/,
  projects: [
    { name: "desktop", grepInvert: /@screens/, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "iphone", grepInvert: once, use: { ...devices["iPhone 15"] } },
    { name: "android", grepInvert: once, use: { ...devices["Pixel 7"] } },
    { name: "firefox", grepInvert: once, use: { ...devices["Desktop Firefox"], viewport: { width: 1100, height: 800 } } },
    { name: "safari", grepInvert: once, use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 720 } } },
    { name: "ipad", grepInvert: once, use: { ...devices["iPad (gen 11)"] } },
    { name: "small-iphone", grepInvert: once, use: { ...devices["iPhone SE"] } },
    { name: "sideways-iphone", grepInvert: once, use: { ...devices["iPhone 15 landscape"] } },
    { name: "screens", grep: /@screens/, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "speed", testIgnore: [], testMatch: /speed\.spec/ },
    // Edge itself is on GitHub's machines, not on every Mac
    ...(ci || process.env.EDGE ? [{ name: "edge", grepInvert: once, use: { ...devices["Desktop Edge"], channel: "msedge", viewport: { width: 1536, height: 730 } } }] : []),
  ],
});
