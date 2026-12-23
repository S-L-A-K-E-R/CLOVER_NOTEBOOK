#include "stb_image_write.h"
#include <stdio.h>
#include <string.h>

static const unsigned char pixels[] = {255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30};
static const float light[] = {1, 0.5f, 0.25f, 2, 2, 2, 0, 0, 0, 4, 4, 4};
static unsigned char written[4096];
static int size;
static void collect(void *context, void *data, int length) {
    if (context == &size && size + length <= (int)sizeof written) memcpy(written + size, data, length);
    size += length;
}
/* Loads what the function wrote to a file. */
static int saved(int done, const char *path) {
    FILE *file = fopen(path, "rb");
    size = file ? (int)fread(written, 1, sizeof written, file) : 0;
    if (file) fclose(file);
    return done && size > 0;
}
static int starts(const char *text) { return !memcmp(written, text, strlen(text)); }
/* The first pixel of an uncompressed BMP: blue of the bottom row */
#define BMP_PIXEL written[54]

CHECK("stbi_write_png") {
    return saved(stbi_write_png("a.png", 2, 2, 3, pixels, 0), "a.png") && starts("\x89PNG") && written[19] == 2 && written[23] == 2;
}
CHECK("stbi_write_bmp") {
    return saved(stbi_write_bmp("a.bmp", 2, 2, 3, pixels), "a.bmp") && starts("BM") && BMP_PIXEL == 255;
}
CHECK("stbi_write_tga, stbi_write_tga_with_rle") {
    stbi_write_tga_with_rle = 0;
    int plain = saved(stbi_write_tga("a.tga", 2, 2, 3, pixels), "a.tga") && written[2] == 2 && written[12] == 2 && size == 18 + 12;
    stbi_write_tga_with_rle = 1;
    return plain && saved(stbi_write_tga("a.tga", 2, 2, 3, pixels), "a.tga") && written[2] == 10;
}
CHECK("stbi_write_jpg") {
    return saved(stbi_write_jpg("a.jpg", 2, 2, 3, pixels, 90), "a.jpg") && starts("\xff\xd8") && written[size - 1] == 0xd9;
}
CHECK("stbi_write_hdr") {
    return saved(stbi_write_hdr("a.hdr", 2, 2, 3, light), "a.hdr") && starts("#?RADIANCE") && written[size - 1] == 131;
}
CHECK("stbi_write_png_to_func, stbi_write_func") {
    stbi_write_func *function = collect;
    size = 0;
    return stbi_write_png_to_func(function, &size, 2, 2, 3, pixels, 6) && starts("\x89PNG");
}
CHECK("stbi_write_bmp_to_func") {
    size = 0;
    return stbi_write_bmp_to_func(collect, &size, 2, 2, 3, pixels) && starts("BM") && size == 54 + 16;
}
CHECK("stbi_write_tga_to_func") {
    size = 0;
    return stbi_write_tga_to_func(collect, &size, 2, 2, 3, pixels) && size > 18;
}
CHECK("stbi_write_jpg_to_func") {
    size = 0;
    return stbi_write_jpg_to_func(collect, &size, 2, 2, 3, pixels, 90) && starts("\xff\xd8");
}
CHECK("stbi_write_hdr_to_func") {
    size = 0;
    return stbi_write_hdr_to_func(collect, &size, 2, 2, 3, light) && starts("#?RADIANCE");
}
CHECK("stbi_flip_vertically_on_write") {
    stbi_flip_vertically_on_write(1);
    size = 0;
    int done = stbi_write_bmp_to_func(collect, &size, 2, 2, 3, pixels);
    stbi_flip_vertically_on_write(0);
    /* Now the red row is last in the picture, so it comes first in the file. */
    return done && BMP_PIXEL == 0 && written[56] == 255;
}
CHECK("stbi_write_png_compression_level, stbi_write_force_png_filter") {
    static unsigned char flat[64 * 64];
    int level = stbi_write_png_compression_level;
    stbi_write_force_png_filter = 0;
    size = 0;
    if (level != 8 || !stbi_write_png_to_func(collect, &size, 64, 64, 1, flat, 0)) return 0;
    int small = size;
    stbi_write_force_png_filter = -1;
    return small < 200;
}
