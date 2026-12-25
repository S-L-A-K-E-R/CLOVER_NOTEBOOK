import { test, expect } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { catalogOf } from "../../src/catalog.ts";
import { checkFiles, checksIn, parseChecks } from "../../src/checks/plan.ts";
import type { Language } from "../../src/language.ts";
import { limitOf } from "../../src/webLimits.ts";
import { openLibraries, saveReport } from "../libraryPanel.ts";

const folder = "src/checks/";
const known = Object.fromEntries(
  ["c/", "c23/", "cpp/"].flatMap((name) =>
    readdirSync(folder + name).map((file) => ["./" + name + file, true]),
  ),
);

for (const [language, name, c23] of [
  ["c", "C", false],
  ["c", "C23", true],
  ["c++", "C++", false],
] as [Language, string, boolean][])
  test(`every feature of every library works in ${name} or is a known web limit`, async ({
    page,
  }, info) => {
    await openLibraries(page);
    if (c23) {
      await page.getByRole("button", { name: "C standard" }).click();
      await page.getByRole("menuitem", { name: "C23" }).click();
    }
    await page
      .getByRole("group", { name: "Language of the examples and checks" })
      .getByRole("button", { name: c23 ? "C" : name, exact: true })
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
    for (const { header } of catalogOf(language, c23)) {
      const start = lines.findIndex((line) => line.startsWith(header + " · "));
      const end = lines.indexOf("", start);
      const results = lines.slice(start, end < 0 ? undefined : end);
      const checks = checkFiles(header, language, known, c23).flatMap((path) =>
        checksIn(parseChecks(readFileSync(folder + path, "utf8")), c23),
      );
      if (!checks.length) wrong.push(`${header} has no checks.`);
      for (const { title, names } of checks) {
        const limited = !!limitOf(header, names, language, c23);
        // A header of a later standard works in part, but stays blocked as a
        // whole. So does <threads.h>, whose locks work without threads.
        const mayWork =
          !limited || ["threads.h", "stdckdint.h"].includes(header);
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
