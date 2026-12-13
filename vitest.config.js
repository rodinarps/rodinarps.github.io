import { defineConfig } from "vitest/config";

// Only the tests use a tool (Vitest). The game itself is plain files that run as they are.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
  },
});
