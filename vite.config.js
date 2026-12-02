import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Dev: forward /api to the local backend (backend/server.js).
  server: { proxy: { "/api": "http://127.0.0.1:5000" } },
});
