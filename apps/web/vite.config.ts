import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

/**
 * The dev proxy follows the server's HOST and PORT from the repo-root .env
 * (shell variables win), with the server's defaults otherwise. These values
 * are only read here; nothing without a VITE_ prefix reaches client code.
 */
function serverTarget(mode: string): string {
  const env = loadEnv(mode, repoRoot, "");
  const host = env["HOST"];
  // A wildcard bind is reachable on loopback; other hosts are used as given.
  const target =
    host === undefined || host === "" || host === "0.0.0.0" || host === "::"
      ? "127.0.0.1"
      : host;
  const port = env["PORT"] ?? "8787";
  return `http://${target.includes(":") ? `[${target}]` : target}:${port}`;
}

export default defineConfig(({ mode }) => ({
  plugins: [
    // Must come before the React plugin.
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: { "/api": serverTarget(mode) },
  },
}));
