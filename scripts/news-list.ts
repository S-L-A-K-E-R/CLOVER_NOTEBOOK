import { writeFileSync } from "node:fs";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type Plugin } from "vite";
import type { Update } from "../src/workbench/news/updates.ts";

type DatedUpdate = Update & { id: string; date: string };

/** An update as the home page reads it. `banner` and `details` are HTML. */
export type PublishedUpdate = {
  id: string;
  date: string;
  title: string;
  text: string;
  details: string[];
  banner: string;
  pictures: { src: string; alt: string }[];
  link?: { label: string; url: string };
};

/**
 * Writes the updates under "What’s new" into updates.json, newest first. The
 * home page, clover-notebook.net, reads it from the published IDE, so that an
 * update appears in both places at once.
 */
export function newsList(): Plugin {
  return {
    name: "news-list",
    apply: "build",
    async writeBundle({ dir }, bundle) {
      if (!dir) throw Error("Missing build directory");
      // The names that the build gave to the screenshots.
      const published = new Map<string, string>();
      for (const file of Object.values(bundle))
        if (file.type === "asset")
          for (const name of file.originalFileNames)
            published.set(name, file.fileName);
      const updates = await readUpdates((source) => {
        const name = published.get(source.replace(/^\//, ""));
        if (!name) throw Error(`The build has no picture ${source}`);
        return name;
      });
      writeFileSync(
        join(dir, "updates.json"),
        JSON.stringify({ version: 1, updates }),
      );
    },
  };
}

/** `address` turns the path of a picture in this repository into its address. */
export async function readUpdates(
  address: (source: string) => string,
): Promise<PublishedUpdate[]> {
  // The updates are components that import styles and pictures, which only Vite
  // can load.
  const server = await createServer({
    configFile: false,
    logLevel: "warn",
    appType: "custom",
    plugins: [react()],
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const { updates } = await server.ssrLoadModule(
      "/src/workbench/news/updates.ts",
    );
    return (updates as DatedUpdate[]).map((update) => ({
      id: update.id,
      date: update.date,
      title: update.title,
      text: update.text,
      details: update.details.map((detail: ReactNode) =>
        renderToStaticMarkup(detail),
      ),
      banner: renderToStaticMarkup(createElement(update.Banner)),
      pictures: (update.pictures ?? []).map(({ src, alt }) => ({
        src: address(src),
        alt,
      })),
      link: update.link,
    }));
  } finally {
    await server.close();
  }
}
