import { msg } from "./i18n/translate.ts";
import { absentCppHeaders, cHeader } from "./cppHeaders.ts";
import type { Language } from "./language.ts";

// What a browser cannot offer to programs. The Libraries panel warns about
// these, and the library check confirms that each one is still missing.
// Keep the wording here, so a pointer to a desktop app only needs one edit.
export type WebLimit = {
  // The affected names. Without names, the whole header is unavailable.
  names?: string[];
  reason: string;
  // Programs in C23 or C++ use a newer C library, which has it.
  onlyBeforeC23?: boolean;
  onlyInCpp?: boolean;
};

const needsC23 = {
  reason: msg(
    "Needs C23 or C++. Choose C23 at the top, or in Settings under Compiler.",
  ),
  onlyBeforeC23: true,
};
const notInLibrary = msg(
  "Not available yet. The C++ library that Clover uses does not have it.",
);
const noThreads = msg(
  "Not available on the web. Programs run on a single thread and cannot start another one.",
);

export const webLimits: Record<string, WebLimit[]> = {
  "setjmp.h": [needsC23],
  "signal.h": [needsC23],
  "threads.h": [
    {
      reason: msg(
        "Not available on the web. The header declares thread APIs, but this runtime is single-threaded.",
      ),
    },
  ],
  "fenv.h": [
    {
      names: ["FE_DOWNWARD", "FE_TOWARDZERO", "FE_UPWARD"],
      reason: msg(
        "Not available on the web. WebAssembly always rounds to the nearest value.",
      ),
    },
    {
      names: [
        "FE_DIVBYZERO",
        "FE_INEXACT",
        "FE_INVALID",
        "FE_OVERFLOW",
        "FE_UNDERFLOW",
      ],
      reason: msg(
        "Not available on the web. WebAssembly does not record floating-point exceptions.",
      ),
    },
  ],
  "stdio.h": [
    {
      names: ["tmpfile", "tmpnam", "L_tmpnam", "TMP_MAX"],
      reason: msg(
        "Not available on the web. There is no folder for temporary files. Use fopen with a name of your own.",
      ),
    },
    { names: ["printf: %Lf", "scanf: %Lf"], ...needsC23 },
  ],
  "stdlib.h": [
    {
      names: ["system"],
      reason: msg(
        "Not available on the web. A browser cannot start other programs.",
      ),
    },
    { names: ["strtold"], ...needsC23 },
  ],
  "wchar.h": [{ names: ["wcstold"], ...needsC23 }],
  "time.h": [{ names: ["clock"], ...needsC23 }],
  "kann.h": [
    {
      names: ["kann_copy_mt"],
      reason: msg(
        "Not available on the web. KANN trains on a single thread here, so there is nothing to copy. Remove this call.",
      ),
    },
  ],
  "miniaudio.h": [
    {
      names: [
        "ma_device_config_init",
        "ma_device_init",
        "ma_device_start",
        "ma_device_stop",
        "ma_device_uninit",
        "ma_context_init",
        "ma_context_get_devices",
      ],
      reason: msg(
        "Not available on the web. Programs cannot open a sound card. Set noDevice in ma_engine_config, read the sound with ma_engine_read_pcm_frames and pass it to play_sound from sound.h.",
      ),
    },
  ],
  "sqlite3.h": [
    {
      names: ["PRAGMA journal_mode = WAL"],
      reason: msg(
        "Not available on the web. It needs memory shared between programs. SQLite keeps its normal journal, and transactions work.",
      ),
    },
  ],
  "unity.h": [
    {
      names: ["TEST_ASSERT: ends the test when it fails"],
      reason: msg(
        "Not available on the web. A failed test runs to its end, but its later assertions are skipped. Return from the test yourself before using a pointer that can be NULL.",
      ),
    },
  ],
  thread: [
    { names: ["thread"], reason: noThreads },
    { names: ["jthread"], reason: noThreads },
  ],
  future: [{ names: ["async, launch: async"], reason: noThreads }],
  chrono: [
    {
      names: ["time zones"],
      reason: msg(
        "Not available on the web. There is no database of time zones.",
      ),
    },
    { names: ["chrono: parse"], reason: notInLibrary },
    { names: ["utc_clock", "tai_clock", "gps_clock"], reason: notInLibrary },
  ],
  ranges: [
    {
      names: [
        "views::as_const",
        "views::cartesian_product",
        "views::chunk",
        "views::slide",
      ],
      reason: notInLibrary,
    },
  ],
  filesystem: [
    {
      names: ["last_write_time", "file_time_type"],
      reason: msg(
        "Not available on the web. Files do not remember when they changed.",
      ),
    },
    {
      names: [
        "create_symlink",
        "create_directory_symlink",
        "read_symlink",
        "copy_symlink",
      ],
      reason: msg("Not available on the web. There are no symbolic links."),
    },
    {
      names: ["hard_link_count"],
      reason: msg("Not available on the web. Links are not counted."),
    },
    {
      names: ["permissions", "perms", "perm_options"],
      reason: msg("Not available on the web. Files have no permissions."),
    },
    {
      names: ["space", "space_info"],
      reason: msg(
        "Not available on the web. Files are in memory, not on a disk.",
      ),
    },
    {
      names: ["temp_directory_path"],
      reason: msg(
        "Not available on the web. There is no folder for temporary files. Use a folder of your own.",
      ),
    },
  ],
  functional: [{ names: ["move_only_function"], reason: notInLibrary }],
  ...Object.fromEntries(
    absentCppHeaders.map((header) => [header, [{ reason: notInLibrary }]]),
  ),
  // Only in C++26, which the C++ library does not have yet.
  "stdbit.h": [needsC23, { reason: notInLibrary, onlyInCpp: true }],
  "stdckdint.h": [needsC23],
};

const limitsIn = (header: string, language: Language, c23: boolean) =>
  (webLimits[cHeader(header) ?? header] ?? []).filter(
    (limit) =>
      (!limit.onlyBeforeC23 || (language === "c" && !c23)) &&
      (!limit.onlyInCpp || language === "c++"),
  );

export function headerLimit(
  header: string,
  language: Language = "c",
  c23 = false,
) {
  return limitsIn(header, language, c23).find((limit) => !limit.names)?.reason;
}
export function partialLimits(
  header: string,
  language: Language = "c",
  c23 = false,
) {
  return limitsIn(header, language, c23).filter((limit) => limit.names);
}
export function limitOf(
  header: string,
  names: string[],
  language: Language = "c",
  c23 = false,
) {
  return limitsIn(header, language, c23).find(
    (limit) => !limit.names || names.every((n) => limit.names!.includes(n)),
  )?.reason;
}
