import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { documentCss } from "./document-css.js";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// `vite build` makes the file other projects use. The Svelte and Vue plugins serve the sample only.
export default defineConfig({
  plugins: [
    documentCss(here("../../apps/web/src/index.css")),
    svelte({ configFile: false }),
    vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === "doc-view" } } }),
  ],
  // ponytail: the renderer still lives in the app. Move it into this package once tests pin its output.
  resolve: { alias: { "@": here("../../apps/web/src") } },
  esbuild: { jsx: "automatic" },
  define: { "import.meta.env.VITE_API_BASE_URL": '""' },
  build: {
    copyPublicDir: false,
    // One classic script: a Laravel page can load it with <script>, a bundler can import it.
    lib: { cssFileName: "doc-view", entry: here("src/doc-view.ts"), fileName: () => "doc-view.js", formats: ["iife"], name: "DocView" },
  },
});
