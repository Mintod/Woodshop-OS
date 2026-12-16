import { defineConfig } from "vitest/config";
import path from "node:path";

// Tests run against a separate database: TEST_DATABASE_URL, or <DATABASE_URL db>_test.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "tests/empty.ts") } },
  test: {
    environment: "node",
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 120000,
    globalSetup: ["tests/global-setup.ts"],
    setupFiles: ["tests/env.ts"],
  },
});
