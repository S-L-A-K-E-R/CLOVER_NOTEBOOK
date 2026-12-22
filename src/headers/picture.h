#ifndef CLOVER_PICTURE_H
#define CLOVER_PICTURE_H
/* Shows a picture next to the program's output. Pixels go row by row from the
   top left, with 1 (gray), 2 (gray, alpha), 3 (RGB) or 4 (RGBA) bytes each,
   exactly as stb_image loads them. */
__attribute__((import_module("clover"), import_name("picture")))
void show_picture(const char *title, const unsigned char *pixels, int width, int height, int channels);
#endif
