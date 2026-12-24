import { msg } from "./i18n/translate.ts";
export const libraries = [
  {
    name: "SDL3 Canvas",
    header: "SDL3/SDL.h",
    description: msg(
      "Clover’s SDL3 subset for one canvas. Draw lines, points and rectangles. Escape sends a quit event. No textures, audio or other events.",
    ),
    file: "bounce.c",
    example: `#include <SDL3/SDL.h>
#include <math.h>

int main(void) {
    SDL_Window *window;
    SDL_Renderer *renderer;
    if (!SDL_Init(SDL_INIT_VIDEO) ||
        !SDL_CreateWindowAndRenderer("Bounce", 480, 240, 0, &window, &renderer))
        return 1;

    bool playing = true;
    while (playing) {
        SDL_Event event;
        while (SDL_PollEvent(&event))
            if (event.type == SDL_EVENT_QUIT) playing = false;

        float t = SDL_GetTicks() / 1000.0f;
        SDL_FRect player = {224 + 188 * sinf(2 * t), 176 - 142 * fabsf(sinf(4 * t)), 32, 32};
        SDL_SetRenderDrawColor(renderer, 18, 24, 35, 255);
        SDL_RenderClear(renderer);
        SDL_SetRenderDrawColor(renderer, 116, 153, 212, 255);
        SDL_RenderLine(renderer, 28, 209, 452, 209);
        SDL_SetRenderDrawColor(renderer, 104, 232, 183, 255);
        SDL_RenderFillRect(renderer, &player);
        SDL_RenderPresent(renderer);
    }
    SDL_DestroyRenderer(renderer);
    SDL_DestroyWindow(window);
    SDL_Quit();
    return 0;
}
`,
  },
  {
    name: "stb_ds",
    header: "stb_ds.h",
    description: msg(
      "Dynamic arrays and hash tables. Clover links the implementation automatically. Use arrfree or hmfree when done.",
    ),
    file: "arrays.c",
    example: `#include <stdio.h>
#include "stb_ds.h"

int main(void) {
    int *values = NULL;
    for (int i = 0; i < 10; ++i) arrput(values, i * i);
    printf("Count: %td, last: %d\\n", arrlen(values), arrlast(values));
    arrfree(values);
    return 0;
}
`,
  },
  {
    name: "Clover Stats",
    header: "stats.h",
    description: msg(
      "Streaming mean, minimum, maximum, population variance and standard deviation. Start with Stats s = {0}.",
    ),
    file: "statistics.c",
    example: `#include <stdio.h>
#include "stats.h"

int main(void) {
    Stats s = {0};
    double scores[] = {2, 4, 4, 4, 5, 5, 7, 9};
    for (size_t i = 0; i < 8; ++i) stats_push(&s, scores[i]);
    printf("Mean %.2f, SD %.2f\\n", stats_mean(&s), stats_stddev(&s));
    return 0;
}
`,
  },
  {
    name: "Clover Plot",
    header: "plot.h",
    description: msg(
      "Line plots, bar charts, histograms and heatmaps with titles, readings under the pointer and PNG export.",
    ),
    file: "chart.c",
    example: `#include <math.h>
#include <stdlib.h>
#include "plot.h"

int main(void) {
    plot_chart("Damped wave", "seconds", "height");
    for (int i = 0; i <= 200; ++i) {
        double x = i / 20.0;
        plot("Wave", x, exp(-x / 4) * cos(4 * x));
        plot("Limit", x, exp(-x / 4));
    }

    const char *cities[] = {"Paris", "Oslo", "Cairo"};
    double january[] = {5, -3, 14}, july[] = {20, 18, 28};
    plot_chart("Average temperature", NULL, "°C");
    for (int i = 0; i < 3; ++i) {
        plot_bar("January", cities[i], january[i]);
        plot_bar("July", cities[i], july[i]);
    }

    plot_chart("Sum of ten dice", "sum", "rolls");
    for (int i = 0; i < 2000; ++i) {
        int sum = 0;
        for (int die = 0; die < 10; ++die) sum += rand() % 6 + 1;
        plot_histogram("Rolls", sum);
    }

    double hills[24 * 48];
    for (int i = 0; i < 24 * 48; ++i) hills[i] = sin(i % 48 / 6.0) * cos(i / 48 / 4.0);
    plot_chart("Hills", "column", "row");
    plot_heatmap("height", hills, 24, 48);
    return 0;
}
`,
  },
  {
    name: "Raylib 2D",
    header: "raylib.h",
    description: msg(
      "Clover’s Canvas adapter for a subset of the Raylib API. Shapes, text, clipping, frame timing, mouse, wheel, keys and typed text.",
    ),
    file: "canvas.c",
    example: `#include "raylib.h"

int main(void) {
    InitWindow(640, 320, "Orbit");
    SetTargetFPS(60);
    while (!WindowShouldClose()) {
        double t = GetTime();
        BeginDrawing();
        ClearBackground((Color){22, 24, 33, 255});
        for (int i = 0; i < 36; ++i) {
            double angle = t - i * 0.06;
            DrawCircle(320 + 160 * cos(angle), 160 + 88 * sin(angle * 2),
                       15 - i * 0.39, (Color){97, 226, 172, 255 - i * 6});
        }
        DrawText("Orbit", 18, 18, 20, RAYWHITE);
        DrawText("Esc to exit", 18, 285, 14, GRAY);
        EndDrawing();
    }
    CloseWindow();
    return 0;
}
`,
  },
  {
    name: "raymath",
    header: "raymath.h",
    description: msg("Raylib 5.5 vector, matrix and quaternion math."),
    file: "vectors.c",
    example: `#include <stdio.h>
#include "raymath.h"

int main(void) {
    Vector2 a = {3, 4};
    Vector2 b = Vector2Normalize(a);
    printf("Unit vector: %.2f, %.2f\\n", b.x, b.y);
    return 0;
}
`,
  },
  {
    name: "cJSON",
    header: "cJSON.h",
    description: msg("Parse, create and serialize JSON in C. Version 1.7.19."),
    file: "data.c",
    example: `#include <stdio.h>
#include "cJSON.h"

int main(void) {
    cJSON *item = cJSON_Parse("{\\"value\\":42}");
    if (!item) return 1;
    printf("Value: %d\\n", cJSON_GetObjectItem(item, "value")->valueint);
    cJSON_Delete(item);
    return 0;
}
`,
  },
  {
    name: "Clover Picture",
    header: "picture.h",
    description: msg(
      "Show a picture from its pixels and save it as PNG. A notebook keeps it below its cell.",
    ),
    file: "mandelbrot.c",
    example: `#include "picture.h"

static unsigned char pixels[320 * 480 * 3];

int main(void) {
    /* The Mandelbrot set: how fast does z = z * z + c escape? */
    unsigned char *p = pixels;
    for (int y = 0; y < 320; y++)
        for (int x = 0; x < 480; x++) {
            double cr = x / 160.0 - 2.1, ci = y / 160.0 - 1, r = 0, i = 0;
            int steps = 0;
            while (r * r + i * i < 4 && steps < 255) {
                double next = r * r - i * i + cr;
                i = 2 * r * i + ci;
                r = next;
                steps++;
            }
            *p++ = steps == 255 ? 0 : steps * 3;
            *p++ = steps == 255 ? 0 : steps * 9;
            *p++ = steps == 255 ? 0 : 60 + steps * 5;
        }
    show_picture("Mandelbrot", pixels, 480, 320, 3);
    return 0;
}
`,
  },
  {
    name: "Clover Sound",
    header: "sound.h",
    description: msg("Play the sound a program computes and save it as WAV."),
    file: "tone.c",
    example: `#include <math.h>
#include "sound.h"

#define RATE 44100

int main(void) {
    static float samples[RATE];
    double notes[] = {261.63, 329.63, 392.00, 523.25};
    for (int i = 0; i < RATE; i++) {
        double t = i / (double)RATE;
        int note = i * 4 / RATE;
        double age = t - note / 4.0;
        samples[i] = 0.4 * sin(2 * 3.14159265 * notes[note] * t) * exp(-6 * age);
    }
    play_sound("Four notes", samples, RATE, 1, RATE);
    return 0;
}
`,
  },
  {
    name: "Clover SoundFont",
    header: "soundfont.h",
    description: msg(
      "CLOVER’s own instruments for TinySoundFont: 16 synthesized sounds for the 128 General MIDI programs, and drums. No file needed.",
    ),
    file: "melody.c",
    example: `#include "sound.h"
#include "soundfont.h"

#define RATE 44100
#define BEAT (RATE / 2)

int main(void) {
    /* Middle C is 60. 0 is a pause. */
    int melody[] = {64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62, 0};
    int bass[] = {48, 43, 45, 43};
    static float song[16 * BEAT * 2];

    tsf *band = tsf_load_clover();
    if (!band) return 1;
    tsf_set_output(band, TSF_STEREO_INTERLEAVED, RATE, -3);
    tsf_channel_set_presetnumber(band, 0, 0, 0);  /* piano */
    tsf_channel_set_presetnumber(band, 1, 32, 0); /* bass */
    tsf_channel_set_bank_preset(band, 9, 128, 0); /* drums */

    for (int beat = 0; beat < 16; beat++) {
        tsf_channel_note_off_all(band, 0);
        if (melody[beat]) tsf_channel_note_on(band, 0, melody[beat], 0.8f);
        if (beat % 4 == 0) {
            tsf_channel_note_off_all(band, 1);
            tsf_channel_note_on(band, 1, bass[beat / 4], 0.7f);
        }
        tsf_channel_note_on(band, 9, beat % 2 ? 38 : 36, 0.6f);
        tsf_render_float(band, song + beat * BEAT * 2, BEAT, 0);
    }
    play_sound("Ode to Joy", song, 16 * BEAT, 2, RATE);
    tsf_close(band);
    return 0;
}
`,
  },
  {
    name: "stb_image",
    header: "stb_image.h",
    description: msg(
      "Load PNG, JPEG, BMP, GIF, TGA, PSD, HDR and PNM pictures. Version 2.30.",
    ),
    file: "photo.c",
    example: `#include <stdio.h>
#include "stb_image.h"
#include "stb_image_write.h"
#include "picture.h"

int main(void) {
    /* Make a picture first. Import a photo and use its name instead. */
    static unsigned char made[200][300][3];
    for (int y = 0; y < 200; y++)
        for (int x = 0; x < 300; x++) {
            made[y][x][0] = x * 255 / 300;
            made[y][x][1] = y * 255 / 200;
            made[y][x][2] = (x / 25 + y / 25) % 2 * 90 + 80;
        }
    stbi_write_png("photo.png", 300, 200, 3, made, 0);

    int width, height, channels;
    unsigned char *photo = stbi_load("photo.png", &width, &height, &channels, 3);
    if (!photo) {
        printf("Cannot load the photo: %s\\n", stbi_failure_reason());
        return 1;
    }
    printf("%d x %d pixels, %d channels\\n", width, height, channels);
    show_picture("Original", photo, width, height, 3);

    /* Swap every color for its opposite. */
    for (int i = 0; i < width * height * 3; i++) photo[i] = 255 - photo[i];
    show_picture("Negative", photo, width, height, 3);
    stbi_image_free(photo);
    return 0;
}
`,
  },
  {
    name: "stb_image_write",
    header: "stb_image_write.h",
    description: msg(
      "Save PNG, JPEG, BMP, TGA and HDR pictures. Version 1.16.",
    ),
    file: "save-picture.c",
    example: `#include <math.h>
#include <stdio.h>
#include "stb_image_write.h"

int main(void) {
    static unsigned char rings[256][256];
    for (int y = 0; y < 256; y++)
        for (int x = 0; x < 256; x++)
            rings[y][x] = 128 + 127 * sin(hypot(x - 128, y - 128) / 5);

    /* The files appear in the Files panel when the program ends. */
    if (!stbi_write_png("rings.png", 256, 256, 1, rings, 0)) return 1;
    if (!stbi_write_jpg("rings.jpg", 256, 256, 1, rings, 85)) return 1;
    puts("Saved rings.png and rings.jpg");
    return 0;
}
`,
  },
  {
    name: "stb_image_resize2",
    header: "stb_image_resize2.h",
    description: msg("Resize pictures with several filters. Version 2.18."),
    file: "resize.c",
    example: `#include "picture.h"
#include "stb_image_resize2.h"

int main(void) {
    static const char *art[] = {
        "..####..", ".#....#.", "#.#..#.#", "#......#",
        "#.#..#.#", "#..##..#", ".#....#.", "..####.."};
    unsigned char small[8][8], large[256 * 256];
    for (int y = 0; y < 8; y++)
        for (int x = 0; x < 8; x++) small[y][x] = art[y][x] == '#' ? 20 : 235;

    show_picture("8 x 8 pixels", small[0], 8, 8, 1);
    stbir_resize_uint8_srgb(small[0], 8, 8, 0, large, 256, 256, 0, STBIR_1CHANNEL);
    show_picture("Smooth", large, 256, 256, 1);
    stbir_resize(small[0], 8, 8, 0, large, 256, 256, 0, STBIR_1CHANNEL,
                 STBIR_TYPE_UINT8_SRGB, STBIR_EDGE_CLAMP, STBIR_FILTER_POINT_SAMPLE);
    show_picture("Sharp", large, 256, 256, 1);
    return 0;
}
`,
  },
  {
    name: "KANN",
    header: "kann.h",
    description: msg(
      "Neural networks: dense, convolutional and recurrent layers, training and saved models. Version r557.",
    ),
    file: "learn.c",
    example: `#include <stdio.h>
#include <stdlib.h>
#include "kann.h"
#include "plot.h"

#define POINTS 400

/* Teaches a small neural network which points are inside a circle. */
int main(void) {
    static float in[POINTS][2], out[POINTS][1];
    kann_srand(1);
    for (int i = 0; i < POINTS; i++) {
        float x = in[i][0] = 2 * kann_drand() - 1, y = in[i][1] = 2 * kann_drand() - 1;
        out[i][0] = x * x + y * y < 0.5f;
    }

    kad_node_t *layer = kann_layer_input(2);
    layer = kad_tanh(kann_layer_dense(layer, 16));
    layer = kad_tanh(kann_layer_dense(layer, 16));
    kann_t *net = kann_new(kann_layer_cost(layer, 1, KANN_C_CEB), 0);

    /* Learn from 40 points at a time. */
    kann_set_batch_size(net, 40);
    int size = kann_size_var(net);
    float *memory = calloc(size, sizeof(float));
    plot_chart("Learning", "round", "error");
    for (int round = 0; round < 300; round++) {
        float error = 0;
        for (int from = 0; from < POINTS; from += 40) {
            float *x = in[from], *y = out[from];
            kann_feed_bind(net, KANN_F_IN, 0, &x);
            kann_feed_bind(net, KANN_F_TRUTH, 0, &y);
            error += kann_cost(net, 0, 1) / (POINTS / 40);
            kann_RMSprop(size, 0.005f, NULL, 0.9f, net->g, net->x, memory);
        }
        plot("Error", round, error);
    }

    kann_set_batch_size(net, 1);
    double map[40 * 40];
    for (int i = 0; i < 40 * 40; i++) {
        float point[] = {(i % 40) / 20.0f - 1, (i / 40) / 20.0f - 1};
        map[i] = kann_apply1(net, point)[0];
    }
    plot_chart("What the network learned", NULL, NULL);
    plot_heatmap("inside the circle", map, 40, 40);
    printf("Center: %.2f, corner: %.2f\\n", map[20 * 40 + 20], map[0]);
    free(memory);
    kann_delete(net);
    return 0;
}
`,
  },
  {
    name: "miniaudio",
    header: "miniaudio.h",
    description: msg(
      "Decode WAV, FLAC and MP3, save WAV, mix, filter and generate sound. Hear the result with sound.h. Version 0.11.26.",
    ),
    file: "effects.c",
    example: `#include <stdio.h>
#include "miniaudio.h"
#include "sound.h"

#define RATE 44100
#define FRAMES (2 * RATE)

/* Mixes a tone and quiet noise, adds an echo and saves the result. */
int main(void) {
    static float mix[FRAMES], noise[FRAMES], echo[FRAMES];

    ma_waveform wave;
    ma_waveform_config shape = ma_waveform_config_init(
        ma_format_f32, 1, RATE, ma_waveform_type_triangle, 0.4, 220);
    ma_waveform_init(&shape, &wave);
    /* Four rising notes, each with a short pause after it */
    for (int note = 0; note < 4; note++) {
        ma_waveform_set_frequency(&wave, 220 + 55 * note);
        ma_waveform_read_pcm_frames(&wave, mix + note * RATE / 4, RATE / 8, NULL);
    }

    ma_noise rain;
    ma_noise_config soft = ma_noise_config_init(ma_format_f32, 1, ma_noise_type_pink, 1, 0.05);
    ma_noise_init(&soft, NULL, &rain);
    ma_noise_read_pcm_frames(&rain, noise, FRAMES, NULL);
    ma_mix_pcm_frames_f32(mix, noise, FRAMES, 1, 1);

    ma_delay delay;
    ma_delay_config room = ma_delay_config_init(1, RATE, RATE / 5, 0.5f);
    ma_delay_init(&room, NULL, &delay);
    ma_delay_process_pcm_frames(&delay, echo, mix, FRAMES);

    play_sound("Four notes in the rain", echo, FRAMES, 1, RATE);

    ma_encoder file;
    ma_encoder_config wav = ma_encoder_config_init(ma_encoding_format_wav, ma_format_f32, 1, RATE);
    if (ma_encoder_init_file("notes.wav", &wav, &file) != MA_SUCCESS) return 1;
    ma_encoder_write_pcm_frames(&file, echo, FRAMES, NULL);
    ma_encoder_uninit(&file);
    puts("Saved notes.wav");
    return 0;
}
`,
  },
  {
    name: "TinySoundFont",
    header: "tsf.h",
    description: msg(
      "Play notes with the instruments of a SoundFont (SF2). Version 0.9.",
    ),
    file: "instruments.c",
    example: `#include <stdio.h>
#include "sound.h"
#include "soundfont.h"
#include "tsf.h"

#define RATE 44100
#define LENGTH (RATE / 2)

int main(void) {
    /* Import a SoundFont and use tsf_load_filename("name.sf2") instead. */
    tsf *font = tsf_load_clover();
    if (!font) return 1;
    tsf_set_output(font, TSF_MONO, RATE, -3);

    static float tour[16 * LENGTH];
    for (int family = 0; family < 16; family++) {
        int program = family * 8;
        printf("%3d  %s\\n", program, tsf_bank_get_presetname(font, 0, program));
        tsf_bank_note_on(font, 0, program, 60, 0.8f);
        tsf_render_float(font, tour + family * LENGTH, LENGTH, 0);
        tsf_bank_note_off(font, 0, program, 60);
    }
    play_sound("One note from every family", tour, 16 * LENGTH, 1, RATE);
    tsf_close(font);
    return 0;
}
`,
  },
  {
    name: "TinyMidiLoader",
    header: "tml.h",
    description: msg(
      "Read MIDI files. Version 0.7. Works together with TinySoundFont.",
    ),
    file: "midi.c",
    example: `#include <stdio.h>
#include "sound.h"
#include "soundfont.h"
#include "tml.h"

#define RATE 44100

/* A very short MIDI file: a rising chord on a guitar. Import a MIDI file and
   use tml_load_filename("name.mid") instead. */
static const unsigned char midi[] = {
    'M', 'T', 'h', 'd', 0, 0, 0, 6, 0, 0, 0, 1, 0, 96,
    'M', 'T', 'r', 'k', 0, 0, 0, 40,
    0, 0xC0, 24,
    0, 0x90, 48, 100, 48, 0x90, 52, 100, 48, 0x90, 55, 100, 48, 0x90, 60, 100,
    0x81, 0x40, 0x80, 48, 0, 0, 0x80, 52, 0, 0, 0x80, 55, 0, 0, 0x80, 60, 0,
    0, 0xFF, 0x2F, 0};

int main(void) {
    static float song[4 * RATE];
    tsf *font = tsf_load_clover();
    tml_message *first = tml_load_memory(midi, sizeof midi);
    if (!font || !first) return 1;
    tsf_set_output(font, TSF_MONO, RATE, 0);

    int done = 0;
    for (tml_message *m = first; m; m = m->next) {
        /* Play up to the time of this message, then follow it. */
        int until = m->time * (RATE / 1000.0);
        if (until > 4 * RATE) break;
        tsf_render_float(font, song + done, until - done, 0);
        done = until;
        if (m->type == TML_PROGRAM_CHANGE)
            tsf_channel_set_presetnumber(font, m->channel, m->program, m->channel == 9);
        else if (m->type == TML_NOTE_ON)
            tsf_channel_note_on(font, m->channel, m->key, m->velocity / 127.0f);
        else if (m->type == TML_NOTE_OFF)
            tsf_channel_note_off(font, m->channel, m->key);
    }
    tsf_render_float(font, song + done, 4 * RATE - done, 0);
    printf("Played %.1f seconds\\n", done / (double)RATE);
    play_sound("Chord", song, 4 * RATE, 1, RATE);
    tml_free(first);
    tsf_close(font);
    return 0;
}
`,
  },
  {
    name: "SQLite",
    header: "sqlite3.h",
    description: msg(
      "A complete SQL database in memory or in a file, with full-text search and JSON. Version 3.55.0.",
    ),
    file: "database.c",
    example: `#include <stdio.h>
#include "sqlite3.h"

int main(void) {
    sqlite3 *db;
    char *error = NULL;
    /* Use a name such as "library.db" to keep the database as a file. */
    if (sqlite3_open(":memory:", &db) != SQLITE_OK) return 1;
    sqlite3_exec(db,
                 "CREATE TABLE book(title TEXT, author TEXT, year INTEGER);"
                 "INSERT INTO book VALUES"
                 " ('Dune', 'Herbert', 1965),"
                 " ('Emma', 'Austen', 1815),"
                 " ('Persuasion', 'Austen', 1817);",
                 NULL, NULL, &error);
    if (error) {
        printf("SQL error: %s\\n", error);
        return 1;
    }

    /* A ? keeps values apart from the SQL text. */
    sqlite3_stmt *books;
    sqlite3_prepare_v2(db, "SELECT title, year FROM book WHERE author = ? ORDER BY year",
                       -1, &books, NULL);
    sqlite3_bind_text(books, 1, "Austen", -1, SQLITE_STATIC);
    while (sqlite3_step(books) == SQLITE_ROW)
        printf("%s (%d)\\n", sqlite3_column_text(books, 0), sqlite3_column_int(books, 1));
    sqlite3_finalize(books);
    sqlite3_close(db);
    return 0;
}
`,
  },
  {
    name: "Unity",
    header: "unity.h",
    description: msg("Unit tests with clear failure messages. Version 2.7.2."),
    file: "tests.c",
    example: `#include <string.h>
#include "unity.h"

/* The code to test */
static void reverse(char *text) {
    for (size_t i = 0, j = strlen(text); i + 1 < j; i++) {
        char last = text[--j];
        text[j] = text[i];
        text[i] = last;
    }
}

/* These run before and after every test. */
void setUp(void) {}
void tearDown(void) {}

static void test_reverses_a_word(void) {
    char word[] = "clover";
    reverse(word);
    TEST_ASSERT_EQUAL_STRING("revolc", word);
}
static void test_keeps_an_empty_text(void) {
    char word[] = "";
    reverse(word);
    TEST_ASSERT_EQUAL_STRING("", word);
}
static void test_twice_changes_nothing(void) {
    char word[] = "stressed";
    reverse(word);
    reverse(word);
    TEST_ASSERT_EQUAL_STRING("stressed", word);
}

int main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_reverses_a_word);
    RUN_TEST(test_keeps_an_empty_text);
    RUN_TEST(test_twice_changes_nothing);
    return UNITY_END();
}
`,
  },
  {
    name: "KISS FFT",
    header: "kiss_fft.h",
    description: msg(
      "Fast Fourier transform of complex numbers. Version 131.1.0.",
    ),
    file: "fourier.c",
    example: `#include <stdio.h>
#include "kiss_fft.h"

int main(void) {
    kiss_fft_cpx in[8] = {{1, 0}, {1, 0}, {1, 0}, {1, 0}}, out[8];
    kiss_fft_cfg plan = kiss_fft_alloc(8, 0, NULL, NULL);
    if (!plan) return 1;
    kiss_fft(plan, in, out);
    for (int i = 0; i < 8; i++) printf("%d: %5.2f %+5.2fi\\n", i, out[i].r, out[i].i);
    kiss_fft_free(plan);
    return 0;
}
`,
  },
  {
    name: "KISS FFT for real numbers",
    header: "kiss_fftr.h",
    description: msg(
      "Find the frequencies in a signal of real numbers. Version 131.1.0.",
    ),
    file: "spectrum.c",
    example: `#include <math.h>
#include <stdio.h>
#include "kiss_fftr.h"
#include "plot.h"

#define PI 3.14159265358979
#define SIZE 1024
#define RATE 1024.0 /* samples per second */

int main(void) {
    static float signal[SIZE];
    static kiss_fft_cpx tones[SIZE / 2 + 1];
    /* Two tones that are hard to tell apart in the signal */
    plot_chart("Signal", "seconds", NULL);
    for (int i = 0; i < SIZE; i++) {
        double t = i / RATE;
        signal[i] = sin(2 * PI * 50 * t) + 0.5 * sin(2 * PI * 120 * t);
        if (i < 200) plot("Signal", t, signal[i]);
    }

    kiss_fftr_cfg plan = kiss_fftr_alloc(SIZE, 0, NULL, NULL);
    kiss_fftr(plan, signal, tones);
    kiss_fftr_free(plan);

    plot_chart("Spectrum", "Hz", "strength");
    for (int i = 0; i < 200; i++) {
        double strength = 2 * hypot(tones[i].r, tones[i].i) / SIZE;
        plot("Strength", i * RATE / SIZE, strength);
        if (strength > 0.1) printf("%.0f Hz: %.2f\\n", i * RATE / SIZE, strength);
    }
    return 0;
}
`,
  },
  {
    name: "microui",
    header: "microui.h",
    description: msg(
      "Windows, buttons, sliders and text boxes for programs that draw their own interface. Version 2.02.",
    ),
    file: "counter.c",
    example: `#include <stdio.h>
#include "microui.h"
#include "microui_raylib.h"

int main(void) {
    static mu_Context ui;
    int count = 0;
    char text[32];
    InitWindow(480, 240, "Counter");
    mu_raylib_init(&ui);
    while (!WindowShouldClose()) {
        mu_raylib_input(&ui);
        mu_begin(&ui);
        if (mu_begin_window(&ui, "Counter", mu_rect(120, 50, 240, 120))) {
            mu_layout_row(&ui, 1, (int[]){-1}, 24);
            snprintf(text, sizeof text, "Pressed %d times", count);
            mu_label(&ui, text);
            mu_layout_row(&ui, 2, (int[]){105, -1}, 28);
            if (mu_button(&ui, "Add one")) count++;
            if (mu_button(&ui, "Start again")) count = 0;
            mu_end_window(&ui);
        }
        mu_end(&ui);

        BeginDrawing();
        ClearBackground((Color){22, 24, 33, 255});
        mu_raylib_draw(&ui);
        EndDrawing();
    }
    CloseWindow();
    return 0;
}
`,
  },
  {
    name: "microui with raylib",
    header: "microui_raylib.h",
    description: msg(
      "Connects microui to CLOVER’s raylib window, so its controls appear and react to mouse and keys.",
    ),
    file: "controls.c",
    example: `#include <stdio.h>
#include "microui_raylib.h"

int main(void) {
    static mu_Context ui;
    static char name[32] = "Clover";
    float size = 60, red = 104, green = 232, blue = 183;
    int outline = 0;

    InitWindow(640, 360, "Controls");
    SetTargetFPS(60);
    mu_raylib_init(&ui);
    while (!WindowShouldClose()) {
        mu_raylib_input(&ui);
        mu_begin(&ui);
        if (mu_begin_window(&ui, "Circle", mu_rect(20, 20, 260, 220))) {
            mu_layout_row(&ui, 2, (int[]){60, -1}, 0);
            mu_label(&ui, "Name");
            mu_textbox(&ui, name, sizeof name);
            mu_label(&ui, "Size");
            mu_slider(&ui, &size, 10, 120);
            mu_label(&ui, "Red");
            mu_slider(&ui, &red, 0, 255);
            mu_label(&ui, "Green");
            mu_slider(&ui, &green, 0, 255);
            mu_label(&ui, "Blue");
            mu_slider(&ui, &blue, 0, 255);
            mu_layout_row(&ui, 2, (int[]){110, -1}, 0);
            mu_checkbox(&ui, "Hollow", &outline);
            if (mu_button(&ui, "Reset")) size = 60;
            mu_end_window(&ui);
        }
        mu_end(&ui);

        BeginDrawing();
        ClearBackground((Color){22, 24, 33, 255});
        DrawCircle(460, 180, size, (Color){red, green, blue, 255});
        if (outline) DrawCircle(460, 180, size * 0.8f, (Color){22, 24, 33, 255});
        DrawText(name, 460 - MeasureText(name, 20) / 2, 320, 20, RAYWHITE);
        mu_raylib_draw(&ui);
        EndDrawing();
    }
    CloseWindow();
    return 0;
}
`,
  },
  {
    name: "Math",
    header: "math.h",
    description: msg(
      "Trigonometric, logarithmic and exponential functions from the C library.",
    ),
    file: "math.c",
    example: `#include <stdio.h>
#include <math.h>

int main(void) {
    printf("Distance: %.2f\\n", hypot(5, 12));
    return 0;
}
`,
  },
];
