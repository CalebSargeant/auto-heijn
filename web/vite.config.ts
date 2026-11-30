import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      // A static file, linked from index.html only.
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,webmanifest}"],
        globIgnores: ["**/enroll*"],
        navigateFallback: "index.html",
        // /cdn-cgi/ belongs to Cloudflare: Access sets its login cookie on /cdn-cgi/access/authorized.
        navigateFallbackDenylist: [/^\/api\//, /^\/enroll/, /^\/cdn-cgi\//],
      },
    }),
  ],
  build: {
    rollupOptions: { input: { main: "index.html", enroll: "enroll.html" } },
    // Inlined assets would be data: URIs, which the CSP refuses for scripts and styles.
    assetsInlineLimit: 0,
  },
  preview: { port: 4173, strictPort: true, proxy: { "/api": "http://127.0.0.1:8099" } },
  test: { include: ["src/**/*.test.ts", "functions/**/*.test.ts"] },
});
