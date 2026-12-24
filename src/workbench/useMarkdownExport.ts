import type { Doc } from "../model";
import type { Notify } from "../notice";
import { err } from "../runtime/protocol";
import { download } from "../ui/common";
import { printPage } from "../ui/printPage";
import { t } from "../i18n/translate.ts";

// Prints a Markdown file or saves it as a web page, looking like its preview.
export function useMarkdownExport(files: Doc[], notify: Notify) {
  async function exportPage(
    file: Doc,
    forPaper: boolean,
    finish: (html: string, title: string) => void | Promise<void>,
  ) {
    try {
      // Loaded on first use, like the preview.
      const page = await import("../markdown/standalonePage");
      await finish(
        await page.standalonePage(file, files, { forPaper }),
        page.pageTitle(file),
      );
    } catch (e) {
      notify(t("Export failed · {problem}", { problem: err(e) }), "error");
    }
  }
  return {
    printMarkdown: (file: Doc) => void exportPage(file, true, printPage),
    downloadWebPage: (file: Doc) =>
      void exportPage(file, false, (html, title) => {
        const name = title + ".html";
        download(name, new Blob([html], { type: "text/html" }));
        notify(t("Downloaded {name}", { name }));
      }),
  };
}
