/* Builds a small SoundFont in memory and hands it to TinySoundFont.
   Format: SoundFont Technical Specification 2.04. */
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include "soundfont.h"

#define CYCLE 256
#define ROOT_KEY 60
#define DRUM_RATE 22050
#define TAU 6.283185307179586

typedef struct {
    unsigned char *data;
    size_t size, capacity;
    int failed;
} Buffer;

static void put(Buffer *b, const void *data, size_t size) {
    if (b->size + size > b->capacity) {
        size_t capacity = (b->size + size) * 2;
        unsigned char *grown = b->failed ? NULL : realloc(b->data, capacity);
        if (!grown) {
            b->failed = 1;
            return;
        }
        b->data = grown;
        b->capacity = capacity;
    }
    memcpy(b->data + b->size, data, size);
    b->size += size;
}
static void put8(Buffer *b, int value) {
    unsigned char byte = value;
    put(b, &byte, 1);
}
static void put16(Buffer *b, int value) {
    put8(b, value);
    put8(b, value >> 8);
}
static void put32(Buffer *b, uint32_t value) {
    put16(b, value);
    put16(b, value >> 16);
}
static void put_name(Buffer *b, const char *name) {
    char text[20] = {0};
    strncpy(text, name, sizeof text - 1);
    put(b, text, sizeof text);
}
static size_t open_chunk(Buffer *b, const char *id, const char *type) {
    put(b, id, 4);
    put32(b, 0);
    size_t start = b->size;
    if (type) put(b, type, 4);
    return start;
}
static void close_chunk(Buffer *b, size_t start) {
    if (b->failed) return;
    uint32_t size = b->size - start;
    for (int i = 0; i < 4; i++) b->data[start - 4 + i] = size >> (8 * i);
}

/* Instruments that hold a note repeat one cycle, built from harmonics. */
typedef struct {
    const char *name;
    float harmonics[8];
    /* Seconds, except sustain, which is a share of the full volume. */
    float attack, decay, sustain, release;
} Family;

static const Family families[16] = {
    {"Piano", {1, .55f, .3f, .22f, .1f, .08f, .04f, .03f}, .002f, 2.2f, 0, .25f},
    {"Bells", {1, 0, 0, .5f, 0, 0, .22f, .1f}, .001f, 1.4f, 0, .6f},
    {"Organ", {1, .8f, .5f, .45f, 0, .3f, 0, .25f}, .008f, .1f, 1, .06f},
    {"Guitar", {1, .7f, .5f, .28f, .22f, .12f, .1f, .05f}, .002f, 1.6f, 0, .15f},
    {"Bass", {1, .75f, .35f, .2f, .08f, .04f, 0, 0}, .003f, 2.0f, .15f, .08f},
    {"Strings", {1, .5f, .33f, .25f, .2f, .16f, .14f, .12f}, .09f, .3f, .85f, .3f},
    {"Ensemble", {1, .6f, .25f, .2f, .1f, .1f, .05f, .05f}, .14f, .3f, .9f, .4f},
    {"Brass", {.8f, 1, .8f, .6f, .4f, .25f, .15f, .1f}, .04f, .2f, .8f, .12f},
    {"Reed", {1, .1f, .7f, .1f, .45f, .05f, .3f, .05f}, .03f, .2f, .85f, .1f},
    {"Pipe", {1, .12f, .15f, 0, .05f, 0, 0, 0}, .04f, .2f, .95f, .12f},
    {"Synth lead", {1, 0, .33f, 0, .2f, 0, .14f, 0}, .004f, .1f, .8f, .08f},
    {"Synth pad", {1, .4f, .3f, .1f, .15f, .05f, .08f, 0}, .4f, .5f, .85f, .9f},
    {"Synth effect", {1, 0, .5f, .3f, 0, .3f, 0, .2f}, .15f, 1.5f, .4f, .8f},
    {"Plucked", {1, .3f, .6f, .15f, .3f, .1f, .15f, .05f}, .001f, .8f, 0, .15f},
    {"Percussive", {1, .2f, 0, .3f, 0, .15f, 0, 0}, .001f, .35f, 0, .15f},
    {"Sound effect", {.5f, .3f, .6f, .4f, .7f, .5f, .8f, .6f}, .1f, 1.0f, .5f, .5f},
};
/* High notes keep fewer harmonics. The others would fold back as noise. */
static const struct { int from, to, harmonics; } ranges[3] = {
    {0, 71, 8}, {72, 95, 4}, {96, 127, 2}};

/* One-shot drums, mixed from a falling tone and noise. */
typedef struct {
    const char *name;
    int from, to, root;
    float seconds, pitch, fall, tone, noise;
    /* 1 keeps only the hiss of the noise, 0 keeps all of it. */
    float hiss;
} Drum;
static const Drum drums[] = {
    {"Kick", 35, 36, 36, .32f, 150, 45, 1, .05f, 0},
    {"Side stick", 37, 37, 37, .06f, 900, 700, .8f, .3f, 0},
    {"Snare", 38, 38, 38, .24f, 210, 160, .5f, .7f, .3f},
    {"Clap", 39, 39, 39, .2f, 0, 0, 0, .9f, .5f},
    {"Snare 2", 40, 40, 40, .2f, 260, 190, .5f, .7f, .4f},
    {"Closed hat", 42, 42, 42, .06f, 0, 0, 0, .6f, 1},
    {"Pedal hat", 44, 44, 44, .09f, 0, 0, 0, .5f, 1},
    {"Open hat", 46, 46, 46, .4f, 0, 0, 0, .6f, 1},
    {"Low tom", 41, 41, 45, .4f, 170, 85, 1, .08f, 0},
    {"Low tom 2", 43, 43, 45, .4f, 170, 85, 1, .08f, 0},
    {"Middle tom", 45, 45, 45, .4f, 170, 85, 1, .08f, 0},
    {"Middle tom 2", 47, 48, 45, .4f, 170, 85, 1, .08f, 0},
    {"Crash", 49, 49, 49, 1.3f, 0, 0, 0, .7f, .9f},
    {"High tom", 50, 50, 45, .4f, 170, 85, 1, .08f, 0},
    {"Cymbals", 51, 59, 55, .8f, 3200, 3100, .15f, .5f, 1},
    {"Percussion", 60, 81, 69, .16f, 620, 540, .9f, .1f, 0},
};
#define FAMILIES (int)(sizeof families / sizeof *families)
#define RANGES (int)(sizeof ranges / sizeof *ranges)
#define DRUMS (int)(sizeof drums / sizeof *drums)
#define SAMPLES (FAMILIES * RANGES + DRUMS)

typedef struct { uint32_t start, end; } Span;

static void put_sample(Buffer *b, double value) {
    if (value > 1) value = 1;
    if (value < -1) value = -1;
    put16(b, (int)(value * 32000));
}
static void put_gap(Buffer *b) {
    for (int i = 0; i < 46; i++) put16(b, 0);
}
static Span put_cycle(Buffer *b, size_t first, const Family *f, int count) {
    Span span = {(b->size - first) / 2, 0};
    double peak = 0, wave[CYCLE];
    for (int i = 0; i < CYCLE; i++) {
        wave[i] = 0;
        for (int h = 0; h < count; h++)
            wave[i] += f->harmonics[h] * sin(TAU * (h + 1) * i / CYCLE);
        if (fabs(wave[i]) > peak) peak = fabs(wave[i]);
    }
    /* Players read slightly past a loop, so store the cycle three times. */
    for (int i = 0; i < 3 * CYCLE; i++)
        put_sample(b, .8 * wave[i % CYCLE] / peak);
    span.end = (b->size - first) / 2;
    put_gap(b);
    return span;
}
static Span put_drum(Buffer *b, size_t first, const Drum *d) {
    Span span = {(b->size - first) / 2, 0};
    int length = d->seconds * DRUM_RATE;
    double phase = 0, previous = 0;
    /* A private generator keeps rand() for the program. */
    uint32_t seed = 12345u + d->from;
    for (int i = 0; i < length; i++) {
        double t = (double)i / length, fade = exp(-5 * t) * (1 - t);
        phase += TAU * (d->fall + (d->pitch - d->fall) * exp(-9 * t)) / DRUM_RATE;
        seed = seed * 1664525u + 1013904223u;
        double noise = (seed >> 16) / 32768.0 - 1;
        double hiss = (noise - previous) / 2;
        previous = noise;
        put_sample(b, fade * (d->tone * sin(phase) +
                              d->noise * (d->hiss * hiss + (1 - d->hiss) * noise)));
    }
    span.end = (b->size - first) / 2;
    put_gap(b);
    return span;
}

/* SoundFont generator numbers */
enum { ATTACK = 34, DECAY = 36, SUSTAIN, RELEASE, INSTRUMENT = 41,
       KEYS = 43, SAMPLE = 53, LOOP, ROOT = 58 };
static int gen(Buffer *b, int id, int value) {
    put16(b, id);
    put16(b, value);
    return 1;
}
static int timecents(float seconds) { return 1200 * log2f(seconds); }

static void put_header(Buffer *b, const char *name, Span span, int loop, int rate) {
    put_name(b, name);
    put32(b, span.start);
    put32(b, span.end);
    put32(b, loop ? span.start + CYCLE : span.start);
    put32(b, loop ? span.start + 2 * CYCLE : span.end);
    put32(b, rate);
    put8(b, ROOT_KEY);
    put8(b, 0);
    put16(b, 0);
    put16(b, 1);
}

tsf *tsf_load_clover(void) {
    Buffer file = {0}, gens = {0}, bags = {0};
    Span spans[SAMPLES];
    size_t riff = open_chunk(&file, "RIFF", "sfbk");

    size_t list = open_chunk(&file, "LIST", "INFO");
    size_t chunk = open_chunk(&file, "ifil", NULL);
    put16(&file, 2);
    put16(&file, 1);
    close_chunk(&file, chunk);
    chunk = open_chunk(&file, "INAM", NULL);
    put(&file, "Clover", 6);
    close_chunk(&file, chunk);
    close_chunk(&file, list);

    list = open_chunk(&file, "LIST", "sdta");
    chunk = open_chunk(&file, "smpl", NULL);
    size_t first = file.size;
    for (int f = 0; f < FAMILIES; f++)
        for (int r = 0; r < RANGES; r++)
            spans[f * RANGES + r] =
                put_cycle(&file, first, &families[f], ranges[r].harmonics);
    for (int d = 0; d < DRUMS; d++)
        spans[FAMILIES * RANGES + d] = put_drum(&file, first, &drums[d]);
    close_chunk(&file, chunk);
    close_chunk(&file, list);

    list = open_chunk(&file, "LIST", "pdta");
    chunk = open_chunk(&file, "phdr", NULL);
    for (int p = 0; p <= 129; p++) {
        char name[20] = "End";
        if (p < 128) strncpy(name, families[p / 8].name, sizeof name - 1);
        if (p == 128) strcpy(name, "Drums");
        put_name(&file, name);
        put16(&file, p < 128 ? p : 0);
        put16(&file, p == 128 ? 128 : 0);
        put16(&file, p);
        for (int i = 0; i < 3; i++) put32(&file, 0);
    }
    close_chunk(&file, chunk);
    chunk = open_chunk(&file, "pbag", NULL);
    for (int p = 0; p <= 129; p++) {
        put16(&file, p);
        put16(&file, 0);
    }
    close_chunk(&file, chunk);
    chunk = open_chunk(&file, "pmod", NULL);
    for (int i = 0; i < 10; i++) put8(&file, 0);
    close_chunk(&file, chunk);
    chunk = open_chunk(&file, "pgen", NULL);
    for (int p = 0; p <= 128; p++)
        gen(&file, INSTRUMENT, p < 128 ? p / 8 : FAMILIES);
    gen(&file, 0, 0);
    close_chunk(&file, chunk);

    chunk = open_chunk(&file, "inst", NULL);
    for (int i = 0; i <= FAMILIES + 1; i++) {
        put_name(&file, i < FAMILIES ? families[i].name : i == FAMILIES ? "Drums" : "End");
        put16(&file, i <= FAMILIES ? i * RANGES : SAMPLES);
    }
    close_chunk(&file, chunk);
    int count = 0;
    for (int s = 0; s < SAMPLES; s++) {
        put16(&bags, count);
        put16(&bags, 0);
        if (s < FAMILIES * RANGES) {
            const Family *f = &families[s / RANGES];
            /* Sustain is a drop in tenths of a decibel. */
            int drop = f->sustain > 0 ? -200 * log10f(f->sustain) : 1000;
            count += gen(&gens, KEYS, ranges[s % RANGES].from | ranges[s % RANGES].to << 8);
            count += gen(&gens, ATTACK, timecents(f->attack));
            count += gen(&gens, DECAY, timecents(f->decay * (drop < 1000 ? 1 : 2.5f)));
            count += gen(&gens, SUSTAIN, drop);
            count += gen(&gens, RELEASE, timecents(f->release));
            count += gen(&gens, LOOP, 1);
        } else {
            const Drum *d = &drums[s - FAMILIES * RANGES];
            count += gen(&gens, KEYS, d->from | d->to << 8);
            count += gen(&gens, RELEASE, timecents(d->seconds));
            count += gen(&gens, ROOT, d->root);
        }
        count += gen(&gens, SAMPLE, s);
    }
    put16(&bags, count);
    put16(&bags, 0);
    gen(&gens, 0, 0);
    chunk = open_chunk(&file, "ibag", NULL);
    put(&file, bags.data, bags.size);
    close_chunk(&file, chunk);
    chunk = open_chunk(&file, "imod", NULL);
    for (int i = 0; i < 10; i++) put8(&file, 0);
    close_chunk(&file, chunk);
    chunk = open_chunk(&file, "igen", NULL);
    put(&file, gens.data, gens.size);
    close_chunk(&file, chunk);

    chunk = open_chunk(&file, "shdr", NULL);
    /* One cycle played at this rate sounds as the root key, middle C. */
    int cycle_rate = CYCLE * 261.6256;
    for (int s = 0; s < SAMPLES; s++) {
        int loop = s < FAMILIES * RANGES;
        put_header(&file, loop ? families[s / RANGES].name : drums[s - FAMILIES * RANGES].name,
                   spans[s], loop, loop ? cycle_rate : DRUM_RATE);
    }
    put_header(&file, "End", (Span){0, 0}, 0, 0);
    close_chunk(&file, chunk);
    close_chunk(&file, list);
    close_chunk(&file, riff);

    tsf *result = file.failed || gens.failed || bags.failed
                      ? NULL
                      : tsf_load_memory(file.data, file.size);
    free(file.data);
    free(gens.data);
    free(bags.data);
    return result;
}
