import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * Vite builds: the homepage and the React demos (multi page - every demo is a real html file,
 * so deep links with query string survive refresh on GitHub Pages).
 *
 * Vanilla demos (demo/vanilla) and the library (queryparams/) are NOT processed by Vite build:
 * scripts/assemble.ts copies them to dist/ as they are. See PLAN.md.
 */
const reactPages = ["demo/react/url-serialiser.html", "demo/react/url-serialiser-mod.html"];

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    watch: {
      ignored: ["**/__linked/**"],
    },
  },
  optimizeDeps: {
    entries: reactPages,
  },
  build: {
    rollupOptions: {
      input: ["index.html", ...reactPages],
    },
  },
});
