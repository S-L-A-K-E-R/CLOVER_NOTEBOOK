#include "stb_image.h"
#include <string.h>

/* Two rows of red, green, blue and (10, 20, 30) */
static const unsigned char png[] = {
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 2, 0, 0, 0, 2,
    8, 2, 0, 0, 0, 253, 212, 154, 115, 0, 0, 0, 19, 73, 68, 65, 84, 120, 218, 99, 248, 207, 192, 192,
    0, 194, 12, 255, 185, 68, 228, 0, 26, 88, 3, 58, 226, 146, 110, 217, 0, 0, 0, 0, 73, 69, 78, 68,
    174, 66, 96, 130};
/* 16-bit gray values 1000 and 65535 */
static const unsigned char png16[] = {
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 2, 0, 0, 0, 1,
    16, 0, 0, 0, 0, 129, 217, 252, 21, 0, 0, 0, 13, 73, 68, 65, 84, 120, 218, 99, 96, 126, 241, 255,
    63, 0, 5, 198, 2, 234, 176, 245, 72, 40, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130};
/* Apple's variant: blue first, multiplied by an alpha of 128 */
static const unsigned char iphone[] = {
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 4, 67, 103, 66, 73, 80, 0, 32, 2, 43, 213, 179, 127,
    0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196,
    137, 0, 0, 0, 7, 73, 68, 65, 84, 99, 48, 146, 76, 105, 0, 0, 202, 112, 233, 171, 0, 0, 0, 0,
    73, 69, 78, 68, 174, 66, 96, 130};
/* One Radiance pixel: 1, 0.5, 0.25 */
static const unsigned char hdr[] = {
    35, 63, 82, 65, 68, 73, 65, 78, 67, 69, 10, 70, 79, 82, 77, 65, 84, 61, 51, 50, 45, 98, 105, 116,
    95, 114, 108, 101, 95, 114, 103, 98, 101, 10, 10, 45, 89, 32, 49, 32, 43, 88, 32, 49, 10, 128, 64, 32,
    129};
/* A red frame for 50 ms, then a blue one for 70 ms */
static const unsigned char gif[] = {
    71, 73, 70, 56, 57, 97, 1, 0, 1, 0, 128, 0, 0, 255, 0, 0, 0, 0, 255, 33, 249, 4, 4, 5,
    0, 0, 0, 44, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 68, 1, 0, 33, 249, 4, 4, 7, 0, 0,
    0, 44, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 76, 1, 0, 59};
static const char zlibbed[] = {120, -38, 75, -50, -55, 47, 75, 45, 82, 72, -58, 66, 1, 0, -109, 73, 10, -115};
static const char deflated[] = {75, -50, -55, 47, 75, 45, 82, 72, -58, 66, 1, 0};
#define CLOVERS "clover clover clover clover"

typedef struct { const unsigned char *bytes; int size, at; } Memory;
static int read_memory(void *user, char *data, int size) {
    Memory *memory = (Memory *)user;
    int left = memory->size - memory->at;
    if (size > left) size = left;
    memcpy(data, memory->bytes + memory->at, size);
    memory->at += size;
    return size;
}
static void skip_memory(void *user, int n) { ((Memory *)user)->at += n; }
static int end_of_memory(void *user) { return ((Memory *)user)->at >= ((Memory *)user)->size; }
static const stbi_io_callbacks callbacks = {read_memory, skip_memory, end_of_memory};

static const char *save(const char *path, const unsigned char *bytes, size_t size) {
    FILE *file = fopen(path, "wb");
    if (file) fwrite(bytes, 1, size, file), fclose(file);
    return path;
}
#define SAVE(data) save("picture", data, sizeof data)
#define MEMORY(data) data, sizeof data
static Memory *memory_of(const unsigned char *bytes, int size) {
    static Memory memory;
    memory.bytes = bytes, memory.size = size, memory.at = 0;
    return &memory;
}
#define USER(data) &callbacks, memory_of(data, sizeof data)
static int x, y, n;
static int colors(unsigned char *pixels) {
    static const unsigned char expected[] = {255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30};
    int right = pixels && x == 2 && y == 2 && n == 3 && !memcmp(pixels, expected, sizeof expected);
    stbi_image_free(pixels);
    return right;
}
static int deep(stbi_us *pixels) {
    int right = pixels && x == 2 && y == 1 && n == 1 && pixels[0] == 1000 && pixels[1] == 65535;
    stbi_image_free(pixels);
    return right;
}
static int light(float *pixels) {
    int right = pixels && x == 1 && n == 3 && pixels[0] == 1 && pixels[1] == 0.5f && pixels[2] == 0.25f;
    stbi_image_free(pixels);
    return right;
}

CHECK("stbi_load_from_memory, stbi_image_free, stbi_uc") {
    return colors(stbi_load_from_memory(MEMORY(png), &x, &y, &n, 0));
}
CHECK("stbi_load_from_callbacks, stbi_io_callbacks") {
    return colors(stbi_load_from_callbacks(USER(png), &x, &y, &n, 0));
}
CHECK("stbi_load") { return colors(stbi_load(SAVE(png), &x, &y, &n, 0)); }
CHECK("stbi_load_from_file") {
    FILE *file = fopen(SAVE(png), "rb");
    return file && colors(stbi_load_from_file(file, &x, &y, &n, 0)) && !fclose(file);
}
CHECK("STBI_default, STBI_grey, STBI_grey_alpha, STBI_rgb, STBI_rgb_alpha") {
    unsigned char *gray = stbi_load_from_memory(MEMORY(png), &x, &y, &n, STBI_grey);
    unsigned char *all = stbi_load_from_memory(MEMORY(png), &x, &y, &n, STBI_rgb_alpha);
    return gray && gray[1] > gray[0] && all && all[3] == 255 && all[4] == 0 && all[5] == 255 &&
           STBI_default == 0 && STBI_grey_alpha == 2 && STBI_rgb == 3;
}
CHECK("stbi_load_gif_from_memory") {
    int *delays, frames;
    unsigned char *pixels = stbi_load_gif_from_memory(MEMORY(gif), &delays, &x, &y, &frames, &n, 4);
    return pixels && frames == 2 && delays[0] == 50 && delays[1] == 70 && pixels[0] == 255 && pixels[6] == 255;
}
CHECK("stbi_load_16_from_memory, stbi_us") {
    return deep(stbi_load_16_from_memory(MEMORY(png16), &x, &y, &n, 0));
}
CHECK("stbi_load_16_from_callbacks") {
    return deep(stbi_load_16_from_callbacks(USER(png16), &x, &y, &n, 0));
}
CHECK("stbi_load_16") { return deep(stbi_load_16(SAVE(png16), &x, &y, &n, 0)); }
CHECK("stbi_load_from_file_16") {
    FILE *file = fopen(SAVE(png16), "rb");
    return file && deep(stbi_load_from_file_16(file, &x, &y, &n, 0));
}
CHECK("stbi_loadf_from_memory") { return light(stbi_loadf_from_memory(MEMORY(hdr), &x, &y, &n, 0)); }
CHECK("stbi_loadf_from_callbacks") { return light(stbi_loadf_from_callbacks(USER(hdr), &x, &y, &n, 0)); }
CHECK("stbi_loadf") { return light(stbi_loadf(SAVE(hdr), &x, &y, &n, 0)); }
CHECK("stbi_loadf_from_file") {
    FILE *file = fopen(SAVE(hdr), "rb");
    return file && light(stbi_loadf_from_file(file, &x, &y, &n, 0));
}
CHECK("stbi_hdr_to_ldr_gamma, stbi_hdr_to_ldr_scale") {
    stbi_hdr_to_ldr_gamma(1);
    stbi_hdr_to_ldr_scale(2);
    unsigned char *pixels = stbi_load_from_memory(MEMORY(hdr), &x, &y, &n, 0);
    stbi_hdr_to_ldr_gamma(2.2f);
    stbi_hdr_to_ldr_scale(1);
    return pixels && pixels[0] == 128 && pixels[1] == 64;
}
CHECK("stbi_ldr_to_hdr_gamma, stbi_ldr_to_hdr_scale") {
    stbi_ldr_to_hdr_gamma(1);
    stbi_ldr_to_hdr_scale(2);
    float *pixels = stbi_loadf_from_memory(MEMORY(png), &x, &y, &n, 0);
    stbi_ldr_to_hdr_gamma(2.2f);
    stbi_ldr_to_hdr_scale(1);
    return pixels && pixels[0] == 2 && near(pixels[9], 20 / 255.0);
}
CHECK("stbi_is_hdr_from_memory, stbi_is_hdr_from_callbacks") {
    return stbi_is_hdr_from_memory(MEMORY(hdr)) && !stbi_is_hdr_from_memory(MEMORY(png)) &&
           stbi_is_hdr_from_callbacks(USER(hdr)) && !stbi_is_hdr_from_callbacks(USER(png));
}
CHECK("stbi_is_hdr, stbi_is_hdr_from_file") {
    FILE *file = fopen(SAVE(hdr), "rb");
    return stbi_is_hdr("picture") && file && stbi_is_hdr_from_file(file);
}
CHECK("stbi_failure_reason") {
    return !stbi_load("missing.png", &x, &y, &n, 0) && same(stbi_failure_reason(), "can't fopen");
}
CHECK("stbi_info_from_memory, stbi_info_from_callbacks") {
    int first = stbi_info_from_memory(MEMORY(png), &x, &y, &n) && x == 2 && y == 2 && n == 3;
    return first && stbi_info_from_callbacks(USER(hdr), &x, &y, &n) && x == 1 && y == 1;
}
CHECK("stbi_info, stbi_info_from_file") {
    FILE *file = fopen(SAVE(png16), "rb");
    return stbi_info("picture", &x, &y, &n) && x == 2 && y == 1 && n == 1 && file && stbi_info_from_file(file, &x, &y, &n);
}
CHECK("stbi_is_16_bit_from_memory, stbi_is_16_bit_from_callbacks") {
    return stbi_is_16_bit_from_memory(MEMORY(png16)) && !stbi_is_16_bit_from_memory(MEMORY(png)) &&
           stbi_is_16_bit_from_callbacks(USER(png16)) && !stbi_is_16_bit_from_callbacks(USER(png));
}
CHECK("stbi_is_16_bit, stbi_is_16_bit_from_file") {
    FILE *file = fopen(SAVE(png16), "rb");
    return stbi_is_16_bit("picture") && file && stbi_is_16_bit_from_file(file);
}
static int apple(int red, int blue) {
    unsigned char *pixels = stbi_load_from_memory(MEMORY(iphone), &x, &y, &n, 0);
    int right = pixels && pixels[0] == red && pixels[2] == blue && pixels[3] == 128;
    stbi_image_free(pixels);
    return right;
}
CHECK("stbi_convert_iphone_png_to_rgb, stbi_set_unpremultiply_on_load") {
    if (!apple(50, 100)) return 0;
    stbi_convert_iphone_png_to_rgb(1);
    if (!apple(100, 50)) return 0;
    stbi_set_unpremultiply_on_load(1);
    int right = apple(199, 100);
    stbi_convert_iphone_png_to_rgb(0);
    stbi_set_unpremultiply_on_load(0);
    return right;
}
CHECK("stbi_set_flip_vertically_on_load") {
    stbi_set_flip_vertically_on_load(1);
    unsigned char *pixels = stbi_load_from_memory(MEMORY(png), &x, &y, &n, 0);
    stbi_set_flip_vertically_on_load(0);
    return pixels && pixels[2] == 255 && pixels[6] == 255;
}
CHECK("stbi_set_unpremultiply_on_load_thread, stbi_convert_iphone_png_to_rgb_thread") {
    stbi_convert_iphone_png_to_rgb_thread(1);
    stbi_set_unpremultiply_on_load_thread(1);
    int right = apple(199, 100);
    stbi_convert_iphone_png_to_rgb_thread(0);
    stbi_set_unpremultiply_on_load_thread(0);
    return right && apple(50, 100);
}
CHECK("stbi_set_flip_vertically_on_load_thread") {
    stbi_set_flip_vertically_on_load_thread(1);
    unsigned char *pixels = stbi_load_from_memory(MEMORY(png), &x, &y, &n, 0);
    stbi_set_flip_vertically_on_load_thread(0);
    return pixels && pixels[2] == 255;
}
static int unpacked(char *text, int length) {
    int right = text && length == sizeof CLOVERS - 1 && !memcmp(text, CLOVERS, length);
    free(text);
    return right;
}
CHECK("stbi_zlib_decode_malloc, stbi_zlib_decode_malloc_guesssize, stbi_zlib_decode_malloc_guesssize_headerflag") {
    int length;
    return unpacked(stbi_zlib_decode_malloc(MEMORY(zlibbed), &length), length) &&
           unpacked(stbi_zlib_decode_malloc_guesssize(MEMORY(zlibbed), 8, &length), length) &&
           unpacked(stbi_zlib_decode_malloc_guesssize_headerflag(MEMORY(deflated), 8, &length, 0), length);
}
CHECK("stbi_zlib_decode_buffer, stbi_zlib_decode_noheader_buffer, stbi_zlib_decode_noheader_malloc") {
    char text[64];
    int length;
    return stbi_zlib_decode_buffer(text, sizeof text, MEMORY(zlibbed)) == sizeof CLOVERS - 1 &&
           stbi_zlib_decode_noheader_buffer(text, sizeof text, MEMORY(deflated)) == sizeof CLOVERS - 1 &&
           !memcmp(text, CLOVERS, sizeof CLOVERS - 1) &&
           unpacked(stbi_zlib_decode_noheader_malloc(MEMORY(deflated), &length), length);
}
