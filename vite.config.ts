import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

/**
 * Turns the interface into an installable web app (`npm run build:web`): adds the
 * files in web/ and a service worker that knows every file in the build. The
 * desktop build doesn't use it.
 */
function webApp(): Plugin {
  const root = fileURLToPath(new URL("./web", import.meta.url));
  const HEAD = `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content" />
    <meta name="description" content="A student planner for tasks, exams, projects and focus. Works offline, with no account." />
    <meta name="theme-color" content="#F7F2E9" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="STUDIÉ" />
    <link rel="manifest" href="./manifest.webmanifest" />
    <link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" />`;
  return {
    name: "studie-web-app",
    transformIndexHtml: { order: "post", handler: (html) => html.replace(/<meta name="viewport"[^>]*>/, HEAD) },
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const add = (fileName: string, source: string | Uint8Array) => this.emitFile({ type: "asset", fileName, source });
        const icons = readdirSync(`${root}/icons`).map((f) => `icons/${f}`);
        const files = ["manifest.webmanifest", ...icons];
        for (const f of files) add(f, readFileSync(`${root}/${f}`));
        // Every browser that can install the app reads woff2, and most people only need Latin letters.
        const skip = /\.woff$|-(cyrillic|greek|vietnamese)(-ext)?-/;
        const built = Object.keys(bundle).filter((f) => f !== "index.html" && !files.includes(f) && !skip.test(f)).sort();
        const hash = createHash("sha256").update(JSON.stringify(built));
        for (const f of files) hash.update(readFileSync(`${root}/${f}`));
        const html = bundle["index.html"];
        if (html?.type === "asset") hash.update(html.source);
        const sw = readFileSync(`${root}/sw.js`, "utf8");
        hash.update(sw);
        add("sw.js", sw.replace("__VERSION__", hash.digest("hex").slice(0, 12)).replace("__FILES__", JSON.stringify(["./", "favicon.svg", ...files, ...built])));
      },
    },
  };
}

const host = process.env.TAURI_DEV_HOST;

// https://v2.tauri.app/start/frontend/vite/
export default defineConfig(({ mode }) => ({
  // Relative paths, so the web app works from any folder on any host.
  base: mode === "web" ? "./" : "/",
  plugins: [react(), tailwindcss(), mode === "web" && webApp()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    target: process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome105" : "safari15",
    minify: !process.env.TAURI_ENV_DEBUG ? "oxc" : false,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
    chunkSizeWarningLimit: 2000,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
}) as any);
