import { defineConfig } from "vitest/config";

const databaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5433/vale_conferir_test";

// Tests erase the tables, so they never run on a database that is not clearly a test one.
if (!new URL(databaseUrl).pathname.endsWith("_test")) {
  throw new Error("The test database name must end with _test.");
}

export default defineConfig({
  test: {
    // The site has its own tests.
    include: ["test/**/*.test.ts"],
    env: { DATABASE_URL: databaseUrl },
    globalSetup: "test/global-setup.ts",
    fileParallelism: false,
  },
});
