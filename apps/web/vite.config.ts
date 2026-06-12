import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import mkcert from "vite-plugin-mkcert";

const enableHttp2Dev = process.env.WEB_HTTP2 === "1";
const enableLocalHttps = process.env.WEB_HTTPS === "1" || enableHttp2Dev;
const disableDevProxy = process.env.WEB_DISABLE_PROXY === "1" || enableHttp2Dev;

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
  server: {
    ...(disableDevProxy
      ? {}
      : {
          proxy: {
            "/api": {
              target: "http://127.0.0.1:8787",
              changeOrigin: true,
            },
          },
        }),
  },
});
