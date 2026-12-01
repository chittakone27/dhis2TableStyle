import { defineConfig, loadEnv } from "vite";
import path from "path";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
const { VITE_REPORT_MODE } = process.env;

// Dev-only: proxies requests for VITE_BASE_URL's path (e.g. /hfml) straight
// through to that DHIS2 instance, so the browser's own requests stay
// same-origin (localhost:xxxx -> localhost:xxxx) and avoid CORS. Production
// builds call VITE_BASE_URL directly (see src/config.js).
// Builds pass a relative VITE_BASE_URL (e.g. "../"), which needs no proxy, so
// the proxy is only set up when it is a full URL.
const env = loadEnv(process.env.NODE_ENV || "development", process.cwd());
const baseUrl = /^https?:\/\//.test(env.VITE_BASE_URL || "")
  ? new URL(env.VITE_BASE_URL)
  : null;
const devProxy = baseUrl
  ? {
      [baseUrl.pathname.replace(/\/+$/, "") || "/api"]: {
        target: baseUrl.origin,
        changeOrigin: true,
        secure: true
      }
    }
  : undefined;

const reportConfig = {
  plugins: [react(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src")
    }
  },
  server: {
    proxy: devProxy
  },
  build: {
    target: "esnext",
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 100000000,
    cssCodeSplit: false,
    brotliSize: false,
    rollupOptions: {
      inlineDynamicImports: true,
      output: {
        manualChunks: () => "everything.js"
      }
    }
  }
};

const appConfig = {
  base: "./",
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src")
    }
  },
  server: {
    proxy: devProxy
  }
};

export default defineConfig(VITE_REPORT_MODE === "app" ? appConfig : reportConfig);
