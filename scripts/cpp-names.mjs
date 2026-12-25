// Lists the names of the C++ library with their headers, for completion. The
// library comes with a file for each header that names what it offers.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { cppEdition } from "../src/cppHeaders.ts";

const folder = "node_modules/wasi-sysroot-wasm32-wasip1/share/libc++/v1/std/";
// What our copy of the library was made without.
const missing =
  /_LIBCPP_HAS_EXPERIMENTAL_OPTIONAL|__STDCPP_B?FLOAT|REMOVED_UNCAUGHT/;
// Names that many headers offer belong to one.
const homes = {
  hash: "functional",
  swap: "utility",
  get: "tuple",
  tuple_size: "tuple",
  tuple_element: "tuple",
  formatter: "format",
  size_t: "cstddef",
  FILE: "cstdio",
  begin: "iterator",
  end: "iterator",
  size: "iterator",
  exchange: "utility",
  pair: "utility",
  move: "utility",
  print: "print",
  println: "print",
  common_type: "type_traits",
  uses_allocator: "memory",
};
// What src/headers/cpp/ adds, from C++23 where nothing else is said.
const oursSince = { chrono: 20 };
const ours = {
  chrono:
    "chrono::clock_cast chrono::clock_time_conversion chrono::from_stream chrono::local_time_format chrono::parse",
  functional: "move_only_function",
  generator: "generator ranges::elements_of pmr::generator",
  iterator:
    "basic_const_iterator const_iterator const_sentinel iter_const_reference_t make_const_iterator make_const_sentinel",
  ranges:
    "ranges::as_const_view ranges::cartesian_product_view ranges::chunk_view ranges::slide_view ranges::views::as_const ranges::views::cartesian_product ranges::views::chunk ranges::views::slide",
  spanstream:
    "basic_ispanstream basic_ospanstream basic_spanbuf basic_spanstream ispanstream ospanstream spanbuf spanstream wispanstream wospanstream wspanbuf wspanstream",
  stacktrace: "basic_stacktrace pmr::stacktrace stacktrace stacktrace_entry",
  stdfloat: "float128_t float32_t float64_t",
};
const names = {};
for (const file of readdirSync(folder)) {
  const header = file.replace(/\.inc$/, "");
  if (!cppEdition.has(header)) continue;
  const found = {};
  const conditions = [];
  for (const row of readFileSync(folder + file, "utf8").split("\n")) {
    const line = row.replace(/\/\/.*/, "").trim();
    const directive = /^#\s*(\w+)\s*(.*)$/.exec(line);
    if (directive) {
      const [, kind, condition] = directive;
      if (kind.startsWith("if"))
        conditions.push({
          year: Number(/_LIBCPP_STD_VER >= (\d+)/.exec(condition)?.[1] ?? 0),
          absent: condition === "0" || missing.test(condition),
        });
      else if (kind === "endif") conditions.pop();
      else if (kind === "else") conditions.at(-1).absent ^= true;
      continue;
    }
    const name =
      /^using (?:::)?std::([\w:]+)\s*(?:_LIBCPP_USING_IF_EXISTS)?;/.exec(
        line,
      )?.[1];
    if (
      !name ||
      name.startsWith("operator") ||
      name.includes("__") ||
      conditions.some(({ absent }) => absent) ||
      (homes[name] && homes[name] !== header)
    )
      continue;
    const year = Math.max(0, ...conditions.map((c) => c.year));
    (found[year] ??= new Set()).add(name);
  }
  if (Object.keys(found).length)
    names[header] = Object.fromEntries(
      Object.entries(found).map(([year, list]) => [year, [...list].join(" ")]),
    );
}
for (const [header, list] of Object.entries(ours)) {
  const found = (names[header] ??= {});
  const year = oursSince[header] ?? 23;
  found[year] = [...(found[year]?.split(" ") ?? []), ...list.split(" ")].join(
    " ",
  );
}
const total = Object.values(names).flatMap(Object.values).join(" ").split(" ");
if (total.length < 2000 || !names.vector || !names.iostream[0].includes("cout"))
  throw Error("The list of C++ names looks wrong.");
writeFileSync(
  "src/editor/cppNames.generated.json",
  JSON.stringify(names, null, 1) + "\n",
);
console.log(`Prepared ${total.length} names of the C++ library`);
