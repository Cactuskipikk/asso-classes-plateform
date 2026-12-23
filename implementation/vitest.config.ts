import path from "node:path";
import { defineConfig } from "vitest/config";
import { getTestDatabaseUrl } from "./tests/support/test-database";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "./tests/support/global-setup.ts",
    // The API tests share one database.
    fileParallelism: false,
    env: { DATABASE_URL: getTestDatabaseUrl() },
  },
});
