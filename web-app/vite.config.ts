import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const bridgePort = Number(process.env.PRAMAAN_BRIDGE_PORT ?? 8787);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { "/api": `http://127.0.0.1:${bridgePort}` },
  },
  base: process.env.VITE_STATIC === "1" ? "./" : "/",
  build: { outDir: process.env.VITE_STATIC === "1" ? "dist-static" : "dist", emptyOutDir: true },
});
