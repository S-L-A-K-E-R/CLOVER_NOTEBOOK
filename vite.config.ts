import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { writeFileSync, readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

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
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "editor",
              test: /node_modules[\\/](@codemirror|@lezer)[\\/]/,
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
      closeBundle() {
        const shell = [
          "./",
          "index.html",
          "clover.svg",
          "manifest.webmanifest",
          "toolchain/assets.json",
          ...readdirSync("dist/assets").map((f) => "assets/" + f),
        ];
        const hash = createHash("sha256")
          .update(JSON.stringify(shell))
          .update(readFileSync("dist/index.html"))
          .update(readFileSync("dist/toolchain/assets.json"))
          .digest("hex")
          .slice(0, 14);
        const worker = readFileSync("public/sw.js", "utf8")
          .replace(/\/\*PRECACHE\*\/\s*\[\]/, JSON.stringify(shell))
          .replace("dev-placeholder", hash);
        writeFileSync("dist/sw.js", worker);
      },
    },
  ],
});
