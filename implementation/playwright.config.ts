import { defineConfig, devices } from "@playwright/test";
import { getTestDatabaseUrl } from "./tests/support/test-database";

const port = 3100;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  // All scenarios share one database.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
  },
  // Teachers and families mostly use a phone.
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: `npx next start -p ${port}`,
    url: `${baseURL}/fr/login`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: getTestDatabaseUrl(),
      AUTH_SECRET: "tests-only-secret",
      AUTH_TRUST_HOST: "true",
      NEXTAUTH_URL: baseURL,
      // The tests run on the seed, so the sign-in page shows its accounts.
      DEMO_MODE: "true",
      // Same time zone as most hosting providers.
      TZ: "UTC",
      // Push keys made for the tests only (030); never use them elsewhere.
      VAPID_PUBLIC_KEY: "BOY3nrSu6gAQAXWyKyAxfXlmKAnVB1pLadNo2SoZUfvUmayfV6HNHN_w0rKc3IDssSMGYOTSXPV9CfzHRyrJIko",
      VAPID_PRIVATE_KEY: "80Pq-u8RqXRgGzKme4buGnSxSZIc2xVNMBy-3ChIOZg",
    },
  },
});
