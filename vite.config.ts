import { defineConfig } from "vite";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Version and build info shown on the About screen (2nd ON).
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
let commit = "dev";
try { commit = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "dev"; } catch { /* not a git checkout */ }
const built = new Date().toISOString().slice(0, 10);

// relative base so the same build works inside the Capacitor and Electron apps and from any folder on a website
export default defineConfig({
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(commit),
    __BUILD_DATE__: JSON.stringify(built),
  },
  build: { outDir: "dist", target: "es2020", chunkSizeWarningLimit: 1200 },
});
