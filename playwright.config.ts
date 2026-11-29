import { defineConfig } from "@playwright/test";

const PORT = 3200;
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, locale: "en-US" },
  // Runs the production build against a seeded database (npm run db:seed). Online payment is off, so the cash journey is tested.
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/en`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: { APP_URL: `http://localhost:${PORT}`, AUTH_SECRET: process.env.AUTH_SECRET ?? "e2e-secret-e2e-secret-e2e-secret-1234", PAYMENT_PROVIDER: "none", NODE_ENV: "production", ...(process.env.DATABASE_URL ? { DATABASE_URL: process.env.DATABASE_URL } : {}) },
  },
});
