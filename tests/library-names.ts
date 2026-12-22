import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");
export const find = (source: string, pattern: RegExp) =>
  [...source.matchAll(pattern)].map((match) => match[1]);

// The public names of every library outside standard C. The library checks must
// cover all of them. Read them from the header, so an update that brings new
// functions fails until they have checks. A new library needs one entry here.
export const libraryNames: Record<string, string[]> = {
  "SDL3/SDL.h": [
    ...find(read("src/headers/SDL.h"), /\b(SDL_[A-Za-z]\w*)/g).filter(
      (name) => !name.startsWith("SDL_IMPORT"),
    ),
    ...find(read("src/headers/SDL.h"), /^typedef uint\w+ (Uint\d+);/gm),
  ],
  "stats.h": find(read("src/headers/stats.h"), /\b(stats_\w+|Stats)\b/g),
  "plot.h": ["plot"],
  "raylib.h": [
    ...find(read("src/headers/raylib.h"), /^CL_IMPORT\((\w+)\)/gm),
    ...find(read("src/headers/raylib.h"), /^static inline \w+ ([A-Z]\w+)\(/gm),
    ...find(read("src/headers/raylib.h"), /^#define (\w+) \(\(Color\)/gm),
    ...find(read("src/headers/raylib.h"), /\b(KEY_\w+|MOUSE_\w+)/g),
    ...find(read("src/headers/raylib.h"), /^typedef struct (\w+)/gm),
  ].filter((name) => name && name !== "canvas"),
  "raymath.h": [
    ...find(read("src/vendor/raymath.h"), /^RMAPI \w+ (\w+)\(/gm),
    ...find(read("src/vendor/raymath.h"), /^typedef struct (\w+)/gm),
    "Quaternion",
    "MatrixToFloat",
    "Vector3ToFloat",
  ],
  "cJSON.h": [
    ...find(read("src/vendor/cJSON.h"), /^CJSON_PUBLIC\([^)]+\) (\w+)\(/gm),
    ...find(read("src/vendor/cJSON.h"), /^#define (cJSON_[A-Z]\w+)/gm),
    ...find(
      read("src/vendor/cJSON.h"),
      /^#define (CJSON_\w+(?:LIMIT|M\w+R|PATCH))/gm,
    ),
    "cJSON",
    "cJSON_Hooks",
  ],
  "stb_ds.h": find(
    read("src/vendor/stb_ds.h"),
    /^#define ((?:arr|hm|sh|str)\w+)\s+stbds_/gm,
  ),
};
