import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { writeFileSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { scalableCss } from "./scripts/scalable-css.ts";

export default defineConfig({
  base: "./",
  optimizeDeps: {
    include: [
      "@bjorn3/browser_wasi_shim",
      "@wasm-idle/llvm-core/clang",
      "@wasm-fmt/clang-format/vite",
      "fflate",
    ],
  },
  worker: { format: "es" },
  css: { postcss: { plugins: [scalableCss()] } },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "editor",
              test: /node_modules[\\/](@codemirror(?![\\/]legacy-modes)|@lezer)[\\/]/,
            },
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    {
      name: "offline-shell",
      apply: "build",
      config(_, { mode }) {
        if (mode === "c23-preview")
          return { publicDir: "preview-public", build: { outDir: "dist-c23" } };
      },
      writeBundle({ dir }) {
        if (!dir) throw Error("Missing build directory");
        const shell = [
          "./",
          "index.html",
          "icons/favicon.svg",
          "manifest.webmanifest",
          "toolchain/assets.json",
          "toolchain/libraries.json",
          // Screenshots of updates are left out: most people never open them.
          ...readdirSync(join(dir, "assets"))
            .filter((f) => !f.endsWith(".webp"))
            .map((f) => "assets/" + f),
        ];
        const hash = createHash("sha256")
          .update(JSON.stringify(shell))
          .update(readFileSync(join(dir, "index.html")))
          .update(readFileSync(join(dir, "toolchain/assets.json")))
          .update(readFileSync(join(dir, "toolchain/libraries.json")))
          .digest("hex")
          .slice(0, 14);
        const worker = readFileSync("public/sw.js", "utf8")
          .replace(/\/\*PRECACHE\*\/\s*\[\]/, JSON.stringify(shell))
          .replace("dev-placeholder", hash);
        writeFileSync(join(dir, "sw.js"), worker);
      },
    },
  ],
});
