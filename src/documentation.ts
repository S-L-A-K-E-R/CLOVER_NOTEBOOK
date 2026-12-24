import { msg } from "./i18n/translate.ts";

// Where each library in the Libraries panel is documented. The same list, with
// the pages about our versions of raylib and SDL, is in web-ide-libraries under
// docs/.
export type DocumentationLink = { label: string; url: string };

// Change this address if the documentation gets its own website.
const libraries =
  "https://github.com/clover-notebook/web-ide-libraries/blob/main/";

// "All functions" opens the most complete list there is. Some authors document
// their functions only in the header, so it opens the version Clover uses.
const all = (url: string) => ({ label: msg("All functions"), url });
const guide = (url: string) => ({ label: msg("Guide"), url });
// For Clover's own small versions of larger libraries
const supported = (page: string) => ({
  label: msg("Supported functions"),
  url: `${libraries}docs/clover/${page}.md`,
});
// The libraries made for Clover Notebook have a repository of their own, because
// they also work in every other C and C++ program.
function own(name: string) {
  const page = `https://github.com/clover-notebook/clover-libraries/blob/main/${name}/README.md`;
  return [
    all(page + "#all-functions"),
    { label: msg("Use it in other programs"), url: page + "#import-it" },
  ];
}
const official = (url: string) => ({
  label: msg("Official documentation"),
  url,
});

const links: Record<string, DocumentationLink[]> = {
  "plot.h": own("plot"),
  "stats.h": own("stats"),
  "picture.h": own("picture"),
  "sound.h": own("sound"),
  "soundfont.h": own("soundfont"),
  "microui_raylib.h": own("microui_raylib"),
  "raylib.h": [
    supported("raylib"),
    official("https://www.raylib.com/cheatsheet/cheatsheet.html"),
  ],
  "SDL3/SDL.h": [
    supported("sdl"),
    official("https://wiki.libsdl.org/SDL3/QuickReference"),
  ],
  "cJSON.h": [
    all(libraries + "cjson/cJSON.h"),
    guide("https://github.com/DaveGamble/cJSON#usage"),
  ],
  "kann.h": [
    all(libraries + "kann/kann.h"),
    guide("https://github.com/attractivechaos/kann"),
  ],
  "kiss_fft.h": [
    all(libraries + "kissfft/kiss_fft.h"),
    guide("https://github.com/mborgerding/kissfft"),
  ],
  "kiss_fftr.h": [
    all(libraries + "kissfft/kiss_fftr.h"),
    guide("https://github.com/mborgerding/kissfft"),
  ],
  "microui.h": [
    all(libraries + "microui/microui.h"),
    guide("https://github.com/rxi/microui/blob/master/doc/usage.md"),
  ],
  // Its website has no list of functions yet, only this manual.
  "miniaudio.h": [guide("https://miniaud.io/docs/manual/")],
  "raymath.h": [
    all("https://www.raylib.com/cheatsheet/raymath_cheatsheet.html"),
  ],
  "sqlite3.h": [
    all("https://sqlite.org/c3ref/funclist.html"),
    guide("https://sqlite.org/cintro.html"),
  ],
  "stb_ds.h": [
    all(libraries + "stb/stb_ds.h"),
    guide("http://nothings.org/stb_ds/"),
  ],
  "stb_image.h": [all(libraries + "stb/stb_image.h")],
  "stb_image_resize2.h": [all(libraries + "stb/stb_image_resize2.h")],
  "stb_image_write.h": [all(libraries + "stb/stb_image_write.h")],
  "tml.h": [all(libraries + "tinysoundfont/tml.h")],
  "tsf.h": [
    all(libraries + "tinysoundfont/tsf.h"),
    guide("https://github.com/schellingb/TinySoundFont"),
  ],
  "unity.h": [
    all(
      "https://github.com/ThrowTheSwitch/Unity/blob/master/docs/UnityAssertionsReference.md",
    ),
    guide(
      "https://github.com/ThrowTheSwitch/Unity/blob/master/docs/UnityGettingStartedGuide.md",
    ),
  ],
};

// The headers of C that C23 added to. Our pages about it are where the code is
// that completes the C library.
const changedInC23 = new Set(
  "assert fenv float inttypes limits math stdarg stdatomic stdbit stdckdint stddef stdint stdio stdlib string tgmath time uchar wchar"
    .split(" ")
    .map((name) => name + ".h"),
);
const c23 = (header: string) => ({
  label: msg("What C23 added"),
  url: `https://github.com/S-L-A-K-E-R/C23_compat/blob/main/docs/${header.slice(0, -2)}.md`,
});

// The standards themselves are not free to read, so their headers use
// cppreference.
export function documentation(header: string): DocumentationLink[] {
  return (
    links[header] ?? [
      all(
        "https://en.cppreference.com/" +
          (header.endsWith(".h")
            ? "c/header/" + header.slice(0, -2)
            : "cpp/header/" + header),
      ),
      ...(changedInC23.has(header) ? [c23(header)] : []),
    ]
  );
}
