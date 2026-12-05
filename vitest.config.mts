import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { __PLUGIN_VERSION__: JSON.stringify("0.0.0-dev") },
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    restoreMocks: true,
  },
});
