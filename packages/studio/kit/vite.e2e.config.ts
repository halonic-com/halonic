import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

/**
 * Builds the pages the end-to-end tests open (e2e/pages), with the kit's real CSS.
 * playwright.config.ts builds them and serves the build with `vite preview`. Only for tests;
 * nothing here ships. The states page has its own config, vite.config.ts.
 */
// biome-ignore lint/style/noDefaultExport: Vite reads a config file's default export, as it does vite.config.ts's
export default defineConfig({
  root: `${import.meta.dirname}/e2e/pages`,
  plugins: [tailwindcss()],
  build: {
    outDir: `${import.meta.dirname}/dist/e2e`,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        "card-head": `${import.meta.dirname}/e2e/pages/card-head.html`,
        "list-row-outline": `${import.meta.dirname}/e2e/pages/list-row-outline.html`,
        "list-sizes": `${import.meta.dirname}/e2e/pages/list-sizes.html`,
        "phone-tab-bar": `${import.meta.dirname}/e2e/pages/phone-tab-bar.html`,
      },
    },
  },
  preview: { host: "127.0.0.1" },
});
