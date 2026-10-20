import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import mkcert from "vite-plugin-mkcert";

const enableHttp2Dev = process.env.WEB_HTTP2 === "1";
const enableLocalHttps = process.env.WEB_HTTPS === "1" || enableHttp2Dev;
const disableDevProxy = process.env.WEB_DISABLE_PROXY === "1" || enableHttp2Dev;

// One `/api` proxy target for both the dev server and `vite preview`, so the
// preview origin reaches the FastAPI backend the same way dev does. The launcher
// (docs-workbench-preview) exports API_HOST/API_PORT for the API it co-starts.
const apiProxyTarget =
  process.env.VITE_API_PROXY_TARGET ||
  `http://${process.env.API_HOST || "127.0.0.1"}:${process.env.API_PORT || "8787"}`;
const apiProxy = { "/api": { target: apiProxyTarget, changeOrigin: true } };

export default defineConfig({
  plugins: [
    react(),
    ...(enableLocalHttps ? [mkcert({ hosts: ["localhost", "127.0.0.1"] })] : []),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  // @tldraw/assets/imports.vite pulls every font/icon via `?url` imports; esbuild
  // pre-bundling turns those into undefined in dev (the Board crashed in
  // formatAssetUrl). Excluded, Vite serves them as normal asset URLs.
  optimizeDeps: {
    exclude: ["@tldraw/assets"],
  },
  server: {
    ...(disableDevProxy ? {} : { proxy: apiProxy }),
  },
  // `vite preview` ignores `server.proxy`; it needs its own block. Without this,
  // /api/* on the preview origin 404s (the gap BE/DB Phase 1.3 closes).
  preview: {
    proxy: apiProxy,
  },
});
