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
  "stats.h": find(read("libraries/clover/stats/stats.h"), /\b(stats_\w+|Stats)\b/g),
  "plot.h": find(read("libraries/clover/plot/plot.h"), /^CL_IMPORT\((\w+)\)/gm),
  "picture.h": ["show_picture"],
  "sound.h": ["play_sound"],
  "soundfont.h": ["tsf_load_clover"],
  "stb_image.h": find(
    read("libraries/stb/stb_image.h").split("#ifdef STB_IMAGE_IMPL")[0],
    /^ *STBIDEF [^;\n]*?\b(stbi_\w+) *\(/gm,
  ).filter((name) => name !== "stbi_convert_wchar_to_utf8"),
  "stb_image_write.h": find(
    read("libraries/stb/stb_image_write.h").split("#ifdef STB_IMAGE_WR")[1],
    /^STBIWDEF \w+ (stbi_\w+)/gm,
  ),
  "stb_image_resize2.h": find(
    read("libraries/stb/stb_image_resize2.h").split("#ifdef STBIR_PROFILE")[0],
    /^STBIRDEF [^;\n]*?\b(stbir_\w+)\(/gm,
  ),
  "kann.h": [
    ...find(
      read("libraries/kann/kann.h"),
      /^(?!#|typedef)[\w ]*\w[ *]+(kann_\w+)\(/gm,
    ),
    ...find(read("libraries/kann/kann.h"), /^#define (kann_\w+)/gm),
    ...find(
      read("libraries/kann/kautodiff.h"),
      /^(?!#|typedef)[\w ]*\w[ *]+(kad_\w+)\(/gm,
    ),
  ],
  "kiss_fft.h": [
    ...find(read("libraries/kissfft/kiss_fft.h"), /KISS_FFT_API (kiss_\w+)\(/g),
    "kiss_fft_free",
  ],
  "kiss_fftr.h": [
    ...find(
      read("libraries/kissfft/kiss_fftr.h"),
      /KISS_FFT_API (kiss_\w+)\(/g,
    ),
    "kiss_fftr_free",
  ],
  "microui.h": [
    ...find(
      read("libraries/microui/microui.h"),
      /^(?:void|int|mu_\w+\*?) (mu_\w+)\(/gm,
    ),
    ...find(read("libraries/microui/microui.h"), /^#define (mu_\w+)\(ctx/gm),
  ],
  "microui_raylib.h": ["mu_raylib_init", "mu_raylib_input", "mu_raylib_draw"],
  "tsf.h": find(
    read("libraries/tinysoundfont/tsf.h").split("#ifdef TSF_IMPL")[0],
    /^TSFDEF [^;\n]*?\b(tsf_\w+)\(/gm,
  ),
  "tml.h": find(
    read("libraries/tinysoundfont/tml.h").split("#ifdef TML_IMPL")[0],
    /^TMLDEF [^;\n]*?\b(tml_\w+)\(/gm,
  ),
  // These three have hundreds of names. Their usual ones stand for the rest.
  "sqlite3.h": `
    sqlite3_open sqlite3_open_v2 sqlite3_close sqlite3_close_v2 sqlite3_exec
    sqlite3_prepare_v2 sqlite3_step sqlite3_reset sqlite3_finalize
    sqlite3_bind_int sqlite3_bind_int64 sqlite3_bind_double sqlite3_bind_text
    sqlite3_bind_blob sqlite3_bind_null sqlite3_bind_parameter_index
    sqlite3_column_count sqlite3_column_name sqlite3_column_type
    sqlite3_column_int sqlite3_column_int64 sqlite3_column_double
    sqlite3_column_text sqlite3_column_blob sqlite3_column_bytes
    sqlite3_errmsg sqlite3_errcode sqlite3_errstr sqlite3_changes
    sqlite3_last_insert_rowid sqlite3_get_table sqlite3_mprintf sqlite3_free
    sqlite3_create_function sqlite3_create_function_v2 sqlite3_create_collation
    sqlite3_aggregate_context sqlite3_user_data sqlite3_value_int
    sqlite3_value_text sqlite3_result_int sqlite3_result_text
    sqlite3_result_error sqlite3_blob_open sqlite3_blob_read sqlite3_blob_write
    sqlite3_backup_init sqlite3_backup_step sqlite3_backup_finish
    sqlite3_serialize sqlite3_deserialize sqlite3_update_hook
    sqlite3_interrupt sqlite3_progress_handler sqlite3_get_autocommit
  `
    .trim()
    .split(/\s+/),
  "miniaudio.h": `
    ma_engine_init ma_engine_uninit ma_engine_read_pcm_frames
    ma_engine_play_sound ma_engine_set_volume ma_sound_init_from_file
    ma_sound_init_from_data_source ma_sound_uninit ma_sound_start ma_sound_stop
    ma_sound_set_volume ma_sound_set_pitch ma_sound_set_pan
    ma_sound_set_looping ma_sound_is_playing ma_sound_at_end
    ma_sound_seek_to_pcm_frame ma_sound_group_init ma_decoder_init_file
    ma_decoder_init_memory ma_decoder_read_pcm_frames
    ma_decoder_seek_to_pcm_frame ma_decoder_get_length_in_pcm_frames
    ma_decoder_uninit ma_decode_file ma_encoder_init_file
    ma_encoder_write_pcm_frames ma_encoder_uninit ma_waveform_init
    ma_waveform_read_pcm_frames ma_noise_init ma_noise_read_pcm_frames
    ma_audio_buffer_init ma_data_source_read_pcm_frames ma_convert_frames
    ma_convert_pcm_frames_format ma_resampler_init
    ma_resampler_process_pcm_frames ma_lpf_init ma_lpf_process_pcm_frames
    ma_hpf_init ma_bpf_init ma_delay_init ma_delay_process_pcm_frames
    ma_mix_pcm_frames_f32 ma_result_description ma_device_init ma_context_init
  `
    .trim()
    .split(/\s+/),
  "unity.h": [
    ..."UNITY_BEGIN UNITY_END RUN_TEST setUp tearDown TEST_MESSAGE".split(" "),
    // Leave out the variants for one size, for each element and with a message.
    ...find(
      read("libraries/unity/unity.h"),
      /^#define (TEST_[A-Z_]+?)\(/gm,
    ).filter(
      (name) =>
        !/^TEST_(ONLY|SOURCE_FILE|INCLUDE_PATH)$|_(MESSAGE|ARRAY|ARRAY_WITHIN|PRINTF)$|EACH_|_(CHAR|HEX)$|_(CHAR|HEX)_|_LEN$|MEMORY$|FLOAT|DOUBLE|THAN_|OR_EQUAL_/.test(
          name,
        ),
    ),
  ],
  "raylib.h": [
    ...find(read("src/headers/raylib.h"), /^CL_IMPORT\((\w+)\)/gm),
    ...find(read("src/headers/raylib.h"), /^static inline \w+ ([A-Z]\w+)\(/gm),
    ...find(read("src/headers/raylib.h"), /^#define (\w+) \(\(Color\)/gm),
    ...find(read("src/headers/raylib.h"), /\b(KEY_\w+|MOUSE_\w+)/g),
    ...find(read("src/headers/raylib.h"), /^typedef struct (\w+)/gm),
  ].filter((name) => name && name !== "canvas"),
  "raymath.h": [
    ...find(read("libraries/raymath/raymath.h"), /^RMAPI \w+ (\w+)\(/gm),
    ...find(read("libraries/raymath/raymath.h"), /^typedef struct (\w+)/gm),
    "Quaternion",
    "MatrixToFloat",
    "Vector3ToFloat",
  ],
  "cJSON.h": [
    ...find(
      read("libraries/cjson/cJSON.h"),
      /^CJSON_PUBLIC\([^)]+\) (\w+)\(/gm,
    ),
    ...find(read("libraries/cjson/cJSON.h"), /^#define (cJSON_[A-Z]\w+)/gm),
    ...find(
      read("libraries/cjson/cJSON.h"),
      /^#define (CJSON_\w+(?:LIMIT|M\w+R|PATCH))/gm,
    ),
    "cJSON",
    "cJSON_Hooks",
  ],
  "stb_ds.h": find(
    read("libraries/stb/stb_ds.h"),
    /^#define ((?:arr|hm|sh|str)\w+)\s+stbds_/gm,
  ),
};
