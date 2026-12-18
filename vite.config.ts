import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  base: "./",
  clearScreen: false,
  build: { rollupOptions: { output: { inlineDynamicImports: true } } },
  test: { pool: "threads", maxWorkers: 1, include: ["tests/**/*.test.ts"] },
});
