import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["evals/**/*.test.ts", "datasets/**/*.test.ts"],
    environment: "node"
  }
});
