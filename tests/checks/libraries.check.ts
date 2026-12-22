import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { catalog } from "../../src/catalog.ts";
import { parseChecks } from "../../src/checks/plan.ts";
import { limitOf } from "../../src/webLimits.ts";
import { openLibraries, saveReport } from "../libraryPanel.ts";

test("every feature of every library works or is a known web limit", async ({
  page,
}, info) => {
  await openLibraries(page);
  await page.getByRole("button", { name: "Check libraries" }).click();
  await expect(page.getByRole("status")).toContainText("Check complete.", {
    timeout: 240000,
  });
  const report = await saveReport(page);
  await info.attach("library-check.txt", { body: report });
  console.log(report.split("\n")[0]);
  const lines = report.split("\n").map((line) => line.trim());

  // Compare with the check files, so a result cannot go missing.
  const wrong: string[] = [];
  for (const { header, edition } of catalog) {
    const name = header.split("/").pop()!.replace(/\.h$/, ".c");
    const start = lines.findIndex((line) => line.startsWith(header + " · "));
    const end = lines.indexOf("", start);
    const results = lines.slice(start, end < 0 ? undefined : end);
    for (const { title, names } of parseChecks(
      readFileSync(`src/checks/c/${name}`, "utf8"),
    ).checks) {
      const limited = !!limitOf(header, names);
      // C23 headers and threads work in part, but stay blocked as a whole.
      const mayWork = !limited || edition === "C23" || header === "threads.h";
      const works = results.includes(`WORKS  ${title}`);
      const missing = results.includes(`NOT AVAILABLE  ${title}`);
      if (!(works && mayWork) && !(missing && limited))
        wrong.push(
          works
            ? `${header}: ${title} works now. Remove it from src/webLimits.ts.`
            : `${header}: ${title}`,
        );
    }
  }
  expect(wrong, report).toEqual([]);
});
