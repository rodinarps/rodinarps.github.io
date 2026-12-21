import { defineConfig } from "vitest/config";

// Only the tests use a tool (Vitest). The game itself is plain files that run as they are.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    // Some tests play thousands of simulated rounds. On a shared build machine, with many test files running at
    // once, they can take several times longer than on a laptop, and the default 5 seconds is not enough there.
    testTimeout: 30_000,
  },
});
