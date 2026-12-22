// What a browser cannot offer to C programs. The Libraries panel warns about
// these, and the library check confirms that each one is still missing.
// Keep the wording here, so a pointer to a desktop app only needs one edit.
export type WebLimit = {
  // The affected names. Without names, the whole header is unavailable.
  names?: string[];
  reason: string;
};

export const notOnWeb = "Not available on the web.";
const noLongDouble = (alternative: string) =>
  `${notOnWeb} The program stops at this call. Use ${alternative} instead.`;
const comingSoon = "Coming soon with C23.";

export const webLimits: Record<string, WebLimit[]> = {
  "setjmp.h": [
    {
      reason: `${notOnWeb} This build lacks WebAssembly non-local jump support.`,
    },
  ],
  "signal.h": [
    { reason: `${notOnWeb} This build does not link WASI signal emulation.` },
  ],
  "threads.h": [
    {
      reason: `${notOnWeb} The header declares thread APIs, but this runtime is single-threaded.`,
    },
  ],
  "fenv.h": [
    {
      names: ["FE_DOWNWARD", "FE_TOWARDZERO", "FE_UPWARD"],
      reason: `${notOnWeb} WebAssembly always rounds to the nearest value.`,
    },
    {
      names: [
        "FE_DIVBYZERO",
        "FE_INEXACT",
        "FE_INVALID",
        "FE_OVERFLOW",
        "FE_UNDERFLOW",
      ],
      reason: `${notOnWeb} WebAssembly does not record floating-point exceptions.`,
    },
  ],
  "stdio.h": [
    {
      names: ["tmpfile", "tmpnam", "L_tmpnam", "TMP_MAX"],
      reason: `${notOnWeb} There is no folder for temporary files. Use fopen with a name of your own.`,
    },
    {
      names: ["printf: %Lf", "scanf: %Lf"],
      reason: `${notOnWeb} The program stops at this conversion. Convert the long double to double and use %f.`,
    },
  ],
  "stdlib.h": [
    {
      names: ["system"],
      reason: `${notOnWeb} A browser cannot start other programs.`,
    },
    { names: ["strtold"], reason: noLongDouble("strtod") },
  ],
  "wchar.h": [{ names: ["wcstold"], reason: noLongDouble("wcstod") }],
  "time.h": [
    {
      names: ["clock"],
      reason: `${notOnWeb} There is no processor clock. Use timespec_get to measure time.`,
    },
  ],
  "kann.h": [
    {
      names: ["kann_copy_mt"],
      reason: `${notOnWeb} KANN trains on a single thread here, so there is nothing to copy. Remove this call.`,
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
      reason: `${notOnWeb} Programs cannot open a sound card. Set noDevice in ma_engine_config, read the sound with ma_engine_read_pcm_frames and pass it to play_sound from sound.h.`,
    },
  ],
  "sqlite3.h": [
    {
      names: ["PRAGMA journal_mode = WAL"],
      reason: `${notOnWeb} It needs memory shared between programs. SQLite keeps its normal journal, and transactions work.`,
    },
  ],
  "unity.h": [
    {
      names: ["TEST_ASSERT: ends the test when it fails"],
      reason: `${notOnWeb} A failed test runs to its end, but its later assertions are skipped. Return from the test yourself before using a pointer that can be NULL.`,
    },
  ],
  "stdbit.h": [{ reason: comingSoon }],
  "stdckdint.h": [{ reason: comingSoon }],
};

export function headerLimit(header: string) {
  return webLimits[header]?.find((limit) => !limit.names)?.reason;
}
export function partialLimits(header: string) {
  return (webLimits[header] ?? []).filter((limit) => limit.names);
}
export function limitOf(header: string, names: string[]) {
  return webLimits[header]?.find(
    (limit) => !limit.names || names.every((n) => limit.names!.includes(n)),
  )?.reason;
}
