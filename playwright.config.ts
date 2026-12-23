import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./browser",
  workers: 1,
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:4173",
    channel: process.env.CHROMIUM_CHANNEL || "chrome",
    viewport: { width: 1350, height: 800 },
  },
  timeout: 50000,
});
