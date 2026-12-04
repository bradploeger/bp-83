import { defineConfig } from "vite";
// relative base so the same build works inside the Capacitor app and under /tools/bp83/ on the website
export default defineConfig({ base: "./", build: { outDir: "dist", target: "es2020", chunkSizeWarningLimit: 1200 } });
