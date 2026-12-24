import { cppLanguage } from "@codemirror/lang-cpp";
import { cppExamples } from "./cppExamples.ts";
import { cHeader, cppFromC, cppHeaders } from "./cppHeaders.ts";
import type { Language } from "./language.ts";
import { libraries } from "./libraries.ts";
import type { Doc } from "./model.ts";
import { headerLimit, partialLimits, type WebLimit } from "./webLimits.ts";
import { msg } from "./i18n/translate.ts";

export const groups = [
  msg("Standard C++"),
  msg("Standard C"),
  msg("Data & formats"),
  msg("Data science"),
  msg("Mathematics"),
  msg("Visuals & games"),
  msg("Sound & music"),
  msg("Testing"),
] as const;
type Group = (typeof groups)[number];
export type Entry = {
  header: string;
  name: string;
  group: Group;
  description: string;
  keywords: string;
  edition?: string;
  // Why the whole header is unavailable, or which parts of it are
  blocked?: string;
  limits?: WebLimit[];
  note?: string;
  sample?: { file: string; example: string };
};

// Every ISO header through C23, including those that a standard lacks here.
const standard: [string, string, string, string][] = [
  ["assert", "C90", msg("Diagnostics and runtime assertions"), "assert NDEBUG"],
  [
    "complex",
    "C99",
    msg("Complex numbers and functions"),
    "cabs creal cimag conj csqrt",
  ],
  [
    "ctype",
    "C90",
    msg("Character classification and case conversion"),
    "isdigit isalpha isspace tolower toupper",
  ],
  ["errno", "C90", msg("Library error codes"), "errno ERANGE EDOM"],
  [
    "fenv",
    "C99",
    msg("Floating-point environment"),
    "feclearexcept fegetround",
  ],
  [
    "float",
    "C90",
    msg("Floating-point limits and precision"),
    "FLT_MAX DBL_EPSILON",
  ],
  [
    "inttypes",
    "C99",
    msg("Portable integer formatting and conversion"),
    "PRIu64 PRId32 strtoimax",
  ],
  ["iso646", "C95", msg("Alternative operator spellings"), "and or not xor"],
  [
    "limits",
    "C90",
    msg("Integer ranges and bit widths"),
    "INT_MAX CHAR_BIT LONG_MIN",
  ],
  [
    "locale",
    "C90",
    msg("Locale settings and conventions"),
    "setlocale localeconv",
  ],
  [
    "math",
    "C90",
    msg("Real-valued mathematics"),
    "sin cos tan pow abs sqrt hypot floor log fmin fmax",
  ],
  ["setjmp", "C90", msg("Non-local jumps"), "setjmp longjmp jmp_buf"],
  ["signal", "C90", msg("Signal handling"), "raise signal SIGINT"],
  ["stdalign", "C11", msg("Alignment macros"), "alignas alignof"],
  [
    "stdarg",
    "C90",
    msg("Variadic arguments"),
    "va_list va_start va_arg va_end",
  ],
  [
    "stdatomic",
    "C11",
    msg("Atomic types and operations"),
    "atomic_int atomic_load atomic_store",
  ],
  [
    "stdbit",
    "C23",
    msg("Bit counting and bit-width helpers"),
    "stdc_count_ones stdc_bit_width",
  ],
  ["stdbool", "C99", msg("Boolean values"), "bool true false"],
  [
    "stdckdint",
    "C23",
    msg("Checked integer arithmetic"),
    "ckd_add ckd_sub ckd_mul",
  ],
  [
    "stddef",
    "C90",
    msg("Common types and offsets"),
    "size_t ptrdiff_t offsetof NULL",
  ],
  [
    "stdint",
    "C99",
    msg("Fixed-width integer types"),
    "uint8_t int32_t uint64_t",
  ],
  [
    "stdio",
    "C90",
    msg("File and terminal input and output"),
    "printf scanf fopen fclose fgets puts FILE fscanf fread fwrite fseek",
  ],
  [
    "stdlib",
    "C90",
    msg("Memory allocation, conversions, sorting and random numbers"),
    "malloc calloc free realloc atoi strtol rand srand qsort bsearch",
  ],
  ["stdnoreturn", "C11", msg("Functions that never return"), "noreturn"],
  [
    "string",
    "C90",
    msg("Strings and memory operations"),
    "strlen strcpy strcmp strstr strcat strtok memcpy memset memmove",
  ],
  ["tgmath", "C99", msg("Type-generic math macros"), "sqrt fabs pow"],
  [
    "threads",
    "C11",
    msg("Threads and synchronization"),
    "thrd_create thrd_join mtx_lock",
  ],
  [
    "time",
    "C90",
    msg("Date, clocks and time conversion"),
    "time_t struct tm clock difftime strftime localtime",
  ],
  [
    "uchar",
    "C11",
    msg("UTF-16 and UTF-32 conversions"),
    "char16_t char32_t mbrtoc16",
  ],
  [
    "wchar",
    "C95",
    msg("Wide characters and strings"),
    "wchar_t wcslen wprintf",
  ],
  ["wctype", "C95", msg("Wide character classification"), "iswalpha towupper"],
];
const extras: [string, Group, string, string?][] = [
  [
    "raylib.h",
    "Visuals & games",
    "canvas drawcircle initwindow drawtext",
    msg("Canvas subset"),
  ],
  [
    "SDL3/SDL.h",
    "Visuals & games",
    "sdl sdl3 sdl_init sdl_renderpresent",
    msg("Canvas subset"),
  ],
  [
    "picture.h",
    "Visuals & games",
    "show_picture image pixels bitmap png photo draw",
  ],
  [
    "stb_image.h",
    "Visuals & games",
    "stbi_load image picture photo png jpeg jpg gif bmp decode",
  ],
  [
    "stb_image_write.h",
    "Visuals & games",
    "stbi_write_png image picture save png jpeg jpg bmp encode",
  ],
  [
    "stb_image_resize2.h",
    "Visuals & games",
    "stbir_resize image picture scale shrink enlarge filter",
  ],
  [
    "microui.h",
    "Visuals & games",
    "mu_button mu_slider gui ui interface window button checkbox textbox",
  ],
  [
    "microui_raylib.h",
    "Visuals & games",
    "mu_raylib_draw gui ui interface window button slider",
  ],
  ["raymath.h", "Mathematics", "vector matrix quaternion"],
  [
    "kiss_fft.h",
    "Mathematics",
    "fourier transform frequency spectrum signal complex",
  ],
  [
    "kiss_fftr.h",
    "Mathematics",
    "fourier transform frequency spectrum signal kiss_fftr",
  ],
  [
    "plot.h",
    "Data science",
    "chart graph points png plot_bar plot_histogram plot_heatmap bar line axis title",
  ],
  [
    "kann.h",
    "Data science",
    "machine learning neural network ai deep train kautodiff kad",
  ],
  [
    "stats.h",
    "Data science",
    "statistics mean stddev stats_push minimum maximum",
  ],
  ["cJSON.h", "Data & formats", "json parse serialize"],
  ["stb_ds.h", "Data & formats", "arrays hashmap arrput hmput"],
  [
    "sqlite3.h",
    "Data & formats",
    "sql database query table sqlite3_open sqlite3_exec fts5 json",
  ],
  ["sound.h", "Sound & music", "play_sound audio samples wav tone"],
  [
    "miniaudio.h",
    "Sound & music",
    "ma_engine ma_decoder audio mp3 flac wav mix filter echo noise",
  ],
  [
    "soundfont.h",
    "Sound & music",
    "tsf_load_clover instruments piano drums notes melody",
  ],
  [
    "tsf.h",
    "Sound & music",
    "tsf_note_on tsf_render_float soundfont sf2 instruments midi",
  ],
  ["tml.h", "Sound & music", "tml_load midi mid notes song"],
  [
    "unity.h",
    "Testing",
    "TEST_ASSERT_EQUAL RUN_TEST unit test assert framework",
  ],
];
// What C++ has under another name: <complex>, <thread>, and words of the language.
const notForCpp = [
  "complex.h",
  "tgmath.h",
  "threads.h",
  "iso646.h",
  "stdalign.h",
  "stdbool.h",
  "stdnoreturn.h",
];

const cCatalog = (c23: boolean): Entry[] => [
  ...extras.map(([header, group, keywords, note]) => {
    const sample = libraries.find((s) => s.header === header)!;
    return {
      header,
      name: sample.name,
      group,
      description: sample.description,
      keywords,
      note,
      limits: partialLimits(header, "c", c23),
      sample,
    };
  }),
  ...standard.map(([stem, edition, description, keywords]): Entry => {
    const header = stem + ".h";
    return {
      header,
      name: header,
      group: "Standard C",
      description,
      keywords,
      edition,
      blocked: headerLimit(header, "c", c23),
      limits: partialLimits(header, "c", c23),
      sample: libraries.find((s) => s.header === header),
    };
  }),
];
export const catalog = cCatalog(false);
const c23Catalog = cCatalog(true);

const cppNames = new Map(
  cppFromC.map(([stem, edition]) => [
    stem + ".h",
    { header: "c" + stem, edition },
  ]),
);
const cppCatalog = [
  ...catalog
    .filter(({ header }) => !notForCpp.includes(header))
    .map((entry): Entry => {
      const known = cppNames.get(entry.header);
      return known ? { ...entry, ...known, name: known.header } : entry;
    }),
  ...cppHeaders
    .map(([header, edition, description, keywords]): Entry => ({
      header,
      name: header,
      group: "Standard C++",
      description,
      keywords,
      edition,
    }))
    .sort((a, b) => (a.header < b.header ? -1 : 1)),
].map((entry): Entry => ({
  ...entry,
  blocked: headerLimit(entry.header, "c++"),
  limits: partialLimits(entry.header, "c++"),
  sample: cppExamples[cHeader(entry.header) ?? entry.header],
}));

/** What programs in a language can include. C23 has more than older C. */
export const catalogOf = (language: Language, c23 = false) =>
  language === "c++" ? cppCatalog : c23 ? c23Catalog : catalog;

export function includeLine(header: string) {
  return header === "SDL3/SDL.h" ||
    !header.endsWith(".h") ||
    catalog.some((e) => e.header === header && e.edition)
    ? `#include <${header}>`
    : `#include "${header}"`;
}

export function included(file?: Doc) {
  const found = new Set<string>();
  if (!file) return found;
  for (const { source } of file.cells?.filter((c) => c.kind !== "markdown") ?? [
    file,
  ]) {
    if (!source.includes("include")) continue;
    cppLanguage.parser.parse(source).iterate({
      enter(node) {
        if (node.name !== "PreprocDirective") return;
        const match = /^#\s*include\s*[<"]([^">]+)[">]/.exec(
          source.slice(node.from, node.to),
        );
        if (match) found.add(match[1]);
        return false;
      },
    });
  }
  return found;
}
