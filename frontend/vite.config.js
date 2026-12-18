import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development, /api/... is forwarded to the backend (same as nginx in Docker).
export default defineConfig({
  plugins: [react()],
  // MapLibre alone is about 1 MB, so the default 500 kB warning always fires.
  build: { chunkSizeWarningLimit: 1600 },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.BACKEND_URL || "http://localhost:8000",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
