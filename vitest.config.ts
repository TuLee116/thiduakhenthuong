import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30000,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://postgres@localhost:5432/tdkt_test",
      STORAGE_DRIVER: "local",
      LOCAL_STORAGE_DIR: ".storage-test",
      LOCAL_STORAGE_SECRET: "test-secret-0123456789abcdef0123456789abcdef",
      APP_ENV: "test",
    },
    hookTimeout: 120000,
  },
});
