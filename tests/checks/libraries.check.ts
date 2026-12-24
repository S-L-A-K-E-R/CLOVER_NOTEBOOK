import { test, expect } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { catalogOf } from "../../src/catalog.ts";
import { checkFiles, parseChecks } from "../../src/checks/plan.ts";
import type { Language } from "../../src/language.ts";
import { limitOf } from "../../src/webLimits.ts";
import { openLibraries, saveReport } from "../libraryPanel.ts";

const folder = "src/checks/";
const known = Object.fromEntries(
  ["c/", "cpp/"].flatMap((name) =>
    readdirSync(folder + name).map((file) => ["./" + name + file, true]),
  ),
);

for (const [language, name] of [
  ["c", "C"],
  ["c++", "C++"],
] as [Language, string][])
  test(`every feature of every library works in ${name} or is a known web limit`, async ({
    page,
  }, info) => {
    await openLibraries(page);
    await page
      .getByRole("group", { name: "Language of the examples and checks" })
      .getByRole("button", { name, exact: true })
      .click();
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
    for (const { header, edition } of catalogOf(language)) {
      const start = lines.findIndex((line) => line.startsWith(header + " · "));
      const end = lines.indexOf("", start);
      const results = lines.slice(start, end < 0 ? undefined : end);
      const checks = checkFiles(header, language, known).flatMap(
        (path) => parseChecks(readFileSync(folder + path, "utf8")).checks,
      );
      if (!checks.length) wrong.push(`${header} has no checks.`);
      for (const { title, names } of checks) {
        const limited = !!limitOf(header, names, language);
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
