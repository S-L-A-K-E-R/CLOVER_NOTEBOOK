import { cppLanguage } from "@codemirror/lang-cpp";
import { libraries } from "./libraries.ts";
import type { Doc } from "./model.ts";
import { headerLimit, partialLimits, type WebLimit } from "./webLimits.ts";

export const groups = [
  "Standard C",
  "Data & formats",
  "Data science",
  "Mathematics",
  "Visuals & games",
  "Sound & music",
  "Testing",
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
  sample?: (typeof libraries)[number];
};

// Include every ISO header through C23, including those absent on wasm32-wasi.
const standard: [string, string, string, string][] = [
  ["assert", "C90", "Diagnostics and runtime assertions", "assert NDEBUG"],
  [
    "complex",
    "C99",
    "Complex numbers and functions",
    "cabs creal cimag conj csqrt",
  ],
  [
    "ctype",
    "C90",
    "Character classification and case conversion",
    "isdigit isalpha isspace tolower toupper",
  ],
  ["errno", "C90", "Library error codes", "errno ERANGE EDOM"],
  ["fenv", "C99", "Floating-point environment", "feclearexcept fegetround"],
  [
    "float",
    "C90",
    "Floating-point limits and precision",
    "FLT_MAX DBL_EPSILON",
  ],
  [
    "inttypes",
    "C99",
    "Portable integer formatting and conversion",
    "PRIu64 PRId32 strtoimax",
  ],
  ["iso646", "C95", "Alternative operator spellings", "and or not xor"],
  [
    "limits",
    "C90",
    "Integer ranges and bit widths",
    "INT_MAX CHAR_BIT LONG_MIN",
  ],
  ["locale", "C90", "Locale settings and conventions", "setlocale localeconv"],
  [
    "math",
    "C90",
    "Real-valued mathematics",
    "sin cos tan pow abs sqrt hypot floor log fmin fmax",
  ],
  ["setjmp", "C90", "Non-local jumps", "setjmp longjmp jmp_buf"],
  ["signal", "C90", "Signal handling", "raise signal SIGINT"],
  ["stdalign", "C11", "Alignment macros", "alignas alignof"],
  ["stdarg", "C90", "Variadic arguments", "va_list va_start va_arg va_end"],
  [
    "stdatomic",
    "C11",
    "Atomic types and operations",
    "atomic_int atomic_load atomic_store",
  ],
  [
    "stdbit",
    "C23",
    "Bit counting and bit-width helpers",
    "stdc_count_ones stdc_bit_width",
  ],
  ["stdbool", "C99", "Boolean values", "bool true false"],
  ["stdckdint", "C23", "Checked integer arithmetic", "ckd_add ckd_sub ckd_mul"],
  [
    "stddef",
    "C90",
    "Common types and offsets",
    "size_t ptrdiff_t offsetof NULL",
  ],
  ["stdint", "C99", "Fixed-width integer types", "uint8_t int32_t uint64_t"],
  [
    "stdio",
    "C90",
    "File and terminal input and output",
    "printf scanf fopen fclose fgets puts FILE fscanf fread fwrite fseek",
  ],
  [
    "stdlib",
    "C90",
    "Memory allocation, conversions, sorting and random numbers",
    "malloc calloc free realloc atoi strtol rand srand qsort bsearch",
  ],
  ["stdnoreturn", "C11", "Functions that never return", "noreturn"],
  [
    "string",
    "C90",
    "Strings and memory operations",
    "strlen strcpy strcmp strstr strcat strtok memcpy memset memmove",
  ],
  ["tgmath", "C99", "Type-generic math macros", "sqrt fabs pow"],
  [
    "threads",
    "C11",
    "Threads and synchronization",
    "thrd_create thrd_join mtx_lock",
  ],
  [
    "time",
    "C90",
    "Date, clocks and time conversion",
    "time_t struct tm clock difftime strftime localtime",
  ],
  [
    "uchar",
    "C11",
    "UTF-16 and UTF-32 conversions",
    "char16_t char32_t mbrtoc16",
  ],
  ["wchar", "C95", "Wide characters and strings", "wchar_t wcslen wprintf"],
  ["wctype", "C95", "Wide character classification", "iswalpha towupper"],
];
const extras: [string, Group, string, string?][] = [
  [
    "raylib.h",
    "Visuals & games",
    "canvas drawcircle initwindow drawtext",
    "Canvas subset",
  ],
  [
    "SDL3/SDL.h",
    "Visuals & games",
    "sdl sdl3 sdl_init sdl_renderpresent",
    "Canvas subset",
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
export const catalog: Entry[] = [
  ...extras.map(([header, group, keywords, note]) => {
    const sample = libraries.find((s) => s.header === header)!;
    return {
      header,
      name: sample.name,
      group,
      description: sample.description,
      keywords,
      note,
      limits: partialLimits(header),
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
      blocked: headerLimit(header),
      limits: partialLimits(header),
      sample: libraries.find((s) => s.header === header),
    };
  }),
];

export function includeLine(header: string) {
  return header === "SDL3/SDL.h" ||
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
