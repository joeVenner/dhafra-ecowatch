import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (spec section 12). Run with `npm run test:e2e`, which points the app
 * at the local Supabase stack in DEMO_MODE. Chromium's fake camera and a fixed GPS fix
 * stand in for the phone.
 */

const PORT = 3200;

/** A spot in Al Dhafra, near Tal Moreeb. */
export const TEST_LOCATION = { latitude: 23.0412, longitude: 53.7957, accuracy: 8 };

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  // One retry: the report flow loads the face model from Google's storage, which is sometimes slow
  // on a cold dev server (logged 8 Dec). A test that needs the retry is reported as "flaky".
  retries: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    permissions: ["camera", "microphone", "geolocation"],
    geolocation: TEST_LOCATION,
    locale: "en-GB",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Pixel 7"],
        launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
      },
    },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
