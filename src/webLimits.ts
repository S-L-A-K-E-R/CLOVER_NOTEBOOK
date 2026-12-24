import { msg } from "./i18n/translate.ts";
import type { Language } from "./language.ts";

// What a browser cannot offer to programs. The Libraries panel warns about
// these, and the library check confirms that each one is still missing.
// Keep the wording here, so a pointer to a desktop app only needs one edit.
export type WebLimit = {
  // The affected names. Without names, the whole header is unavailable.
  names?: string[];
  reason: string;
  // C++ programs use a newer C library, which has some of what C lacks here.
  onlyInC?: boolean;
};

const comingSoon = msg("Coming soon with C23.");

export const webLimits: Record<string, WebLimit[]> = {
  "setjmp.h": [
    {
      reason: msg(
        "Not available on the web. This build lacks WebAssembly non-local jump support.",
      ),
      onlyInC: true,
    },
  ],
  "signal.h": [
    {
      reason: msg(
        "Not available on the web. This build does not link WASI signal emulation.",
      ),
      onlyInC: true,
    },
  ],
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
    {
      names: ["printf: %Lf", "scanf: %Lf"],
      reason: msg(
        "Not available on the web. The program stops at this conversion. Convert the long double to double and use %f.",
      ),
      onlyInC: true,
    },
  ],
  "stdlib.h": [
    {
      names: ["system"],
      reason: msg(
        "Not available on the web. A browser cannot start other programs.",
      ),
    },
    {
      names: ["strtold"],
      reason: msg(
        "Not available on the web. The program stops at this call. Use strtod instead.",
      ),
      onlyInC: true,
    },
  ],
  "wchar.h": [
    {
      names: ["wcstold"],
      reason: msg(
        "Not available on the web. The program stops at this call. Use wcstod instead.",
      ),
      onlyInC: true,
    },
  ],
  "time.h": [
    {
      names: ["clock"],
      reason: msg(
        "Not available on the web. There is no processor clock. Use timespec_get to measure time.",
      ),
      onlyInC: true,
    },
  ],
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
  "stdbit.h": [{ reason: comingSoon }],
  "stdckdint.h": [{ reason: comingSoon, onlyInC: true }],
};

const limitsIn = (header: string, language: Language) =>
  (webLimits[header] ?? []).filter(
    (limit) => language === "c" || !limit.onlyInC,
  );

export function headerLimit(header: string, language: Language = "c") {
  return limitsIn(header, language).find((limit) => !limit.names)?.reason;
}
export function partialLimits(header: string, language: Language = "c") {
  return limitsIn(header, language).filter((limit) => limit.names);
}
export function limitOf(
  header: string,
  names: string[],
  language: Language = "c",
) {
  return limitsIn(header, language).find(
    (limit) => !limit.names || names.every((n) => limit.names!.includes(n)),
  )?.reason;
}
