import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { writeFileSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { loadingScreen } from "./scripts/loading-screen.ts";
import { newsList } from "./scripts/news-list.ts";
import { onlyWoff2 } from "./scripts/only-woff2.ts";
import { scalableCss } from "./scripts/scalable-css.ts";
import { twoWayCss } from "./scripts/two-way-css.ts";

// What only some files need. Browsers download it on first use and then keep it
// for offline use, see public/sw.js.
const onDemand = new RegExp(
  [
    /node_modules[\\/](katex|mermaid|@mermaid-js|pdfjs-dist)[\\/]/,
    /node_modules[\\/]@fontsource[\\/](?!jetbrains-mono)/,
    /[\\/]i18n[\\/]catalogs[\\/]/,
    /[\\/]tutorial[\\/]translations[\\/]/,
    /node_modules[\\/]@fontsource.*-cyrillic-/,
    /[\\/]libraries[\\/]signatures[\\/](?!headers\.json)/,
  ]
    .map(({ source }) => source)
    .join("|"),
);
const chunkName = ({ moduleIds }: { moduleIds: string[] }) =>
  moduleIds.some((id) => onDemand.test(id))
    ? "assets/on-demand/[name]-[hash].js"
    : "assets/[name]-[hash].js";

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
  worker: {
    format: "es",
    rolldownOptions: {
      output: { entryFileNames: chunkName, chunkFileNames: chunkName },
    },
  },
  css: { postcss: { plugins: [twoWayCss(), scalableCss(), onlyWoff2()] } },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        chunkFileNames: chunkName,
        assetFileNames: ({ originalFileNames }) =>
          originalFileNames.some((name) => onDemand.test(name))
            ? "assets/on-demand/[name]-[hash][extname]"
            : "assets/[name]-[hash][extname]",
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
    loadingScreen(),
    newsList(),
    {
      name: "offline-shell",
      apply: "build",
      writeBundle({ dir }) {
        if (!dir) throw Error("Missing build directory");
        const shell = [
          "./",
          "index.html",
          "icons/favicon.svg",
          "manifest.webmanifest",
          "toolchain/assets.json",
          "toolchain/libraries.json",
          "toolchain/modern.json",
          "toolchain/checks.json",
          // Screenshots of updates are left out: most people never open them.
          ...readdirSync(join(dir, "assets"), { withFileTypes: true })
            .filter((f) => f.isFile() && !f.name.endsWith(".webp"))
            .map((f) => "assets/" + f.name),
        ];
        const hash = createHash("sha256")
          .update(JSON.stringify(shell))
          .update(readFileSync(join(dir, "index.html")))
          .update(readFileSync(join(dir, "toolchain/assets.json")))
          .update(readFileSync(join(dir, "toolchain/libraries.json")))
          .update(readFileSync(join(dir, "toolchain/modern.json")))
          .update(readFileSync(join(dir, "toolchain/checks.json")))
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
