#include "stb_image_resize2.h"

static const unsigned char dots[] = {0, 100, 200, 100};
static unsigned char bytes[64];
static float values[64];
static float box(float x, float scale, void *user) {
    (void)scale, (void)user;
    return x >= -0.5f && x < 0.5f;
}
static float half(float scale, void *user) {
    (void)scale, (void)user;
    return 0.5f;
}
static const void *input_row(void *space, const void *row, int count, int x, int y, void *user) {
    (void)row, (void)x, (void)user;
    unsigned char *out = (unsigned char *)space;
    for (int i = 0; i < count; i++) out[i] = (unsigned char)(y * 50);
    return space;
}
static int rows;
static void output_row(const void *row, int count, int y, void *user) {
    *(int *)user += ((const unsigned char *)row)[count - 1] + y;
    rows++;
}
static STBIR_RESIZE start(int width, int height) {
    STBIR_RESIZE resize;
    stbir_resize_init(&resize, dots, 2, 2, 0, bytes, width, height, 0, STBIR_1CHANNEL, STBIR_TYPE_UINT8);
    return resize;
}

CHECK("stbir_resize_uint8_linear, stbir_pixel_layout, STBIR_1CHANNEL") {
    return stbir_resize_uint8_linear(dots, 2, 2, 0, bytes, 1, 1, 0, STBIR_1CHANNEL) == bytes && bytes[0] == 100;
}
CHECK("stbir_resize_uint8_srgb, STBIR_RGB, STBIR_RGBA, STBIR_4CHANNEL") {
    static const unsigned char pair[] = {0, 0, 0, 255, 255, 255};
    /* Half the light is brighter than half the byte value. */
    return stbir_resize_uint8_srgb(pair, 2, 1, 0, bytes, 1, 1, 0, STBIR_RGB) && bytes[0] == 188 && bytes[2] == 188 &&
           STBIR_RGBA != STBIR_4CHANNEL;
}
CHECK("stbir_resize_uint8_srgb: a gradient stays smooth") {
    /* Wide rows take another path through the library than single pixels. */
    static unsigned char ramp[8], wide[64];
    for (int i = 0; i < 8; i++) ramp[i] = (unsigned char)(20 + 25 * i);
    if (!stbir_resize_uint8_srgb(ramp, 8, 1, 0, wide, 64, 1, 0, STBIR_1CHANNEL)) return 0;
    for (int i = 1; i < 64; i++) if (wide[i] + 3 < wide[i - 1]) return 0;
    return wide[63] > 180;
}
CHECK("stbir_resize_float_linear") {
    static const float line[] = {1, 3};
    return stbir_resize_float_linear(line, 2, 1, 0, values, 1, 1, 0, STBIR_1CHANNEL) && near(values[0], 2);
}
CHECK("stbir_resize, stbir_edge, stbir_filter, stbir_datatype") {
    stbir_edge edge = STBIR_EDGE_CLAMP;
    stbir_filter filter = STBIR_FILTER_BOX;
    stbir_datatype type = STBIR_TYPE_UINT8;
    return stbir_resize(dots, 2, 2, 0, bytes, 4, 4, 0, STBIR_1CHANNEL, type, edge, filter) == bytes &&
           bytes[0] == 0 && bytes[1] == 0 && bytes[3] == 100 && bytes[12] == 200;
}
CHECK("STBIR_EDGE_CLAMP, STBIR_EDGE_REFLECT, STBIR_EDGE_WRAP, STBIR_EDGE_ZERO") {
    stbir_edge edges[] = {STBIR_EDGE_CLAMP, STBIR_EDGE_REFLECT, STBIR_EDGE_WRAP, STBIR_EDGE_ZERO};
    int corners[4];
    for (int i = 0; i < 4; i++) {
        if (!stbir_resize(dots, 2, 2, 0, bytes, 4, 4, 0, STBIR_1CHANNEL, STBIR_TYPE_UINT8, edges[i], STBIR_FILTER_TRIANGLE)) return 0;
        corners[i] = bytes[15];
    }
    /* Bilinear corners keep the value, mix in the other side or fade to zero. */
    return corners[0] == 100 && corners[1] == 100 && corners[2] != 100 && corners[3] < 100;
}
CHECK("STBIR_FILTER_DEFAULT, STBIR_FILTER_BOX, STBIR_FILTER_TRIANGLE, STBIR_FILTER_CUBICBSPLINE, STBIR_FILTER_CATMULLROM, STBIR_FILTER_MITCHELL, STBIR_FILTER_POINT_SAMPLE") {
    for (int filter = STBIR_FILTER_DEFAULT; filter <= STBIR_FILTER_POINT_SAMPLE; filter++) {
        static const unsigned char flat[] = {90, 90, 90, 90};
        if (!stbir_resize(flat, 2, 2, 0, bytes, 5, 5, 0, STBIR_1CHANNEL, STBIR_TYPE_UINT8, STBIR_EDGE_CLAMP, (stbir_filter)filter)) return 0;
        for (int i = 0; i < 25; i++) if (bytes[i] != 90) return 0;
    }
    return STBIR_FILTER_BOX == 1 && STBIR_FILTER_TRIANGLE == 2 && STBIR_FILTER_CUBICBSPLINE == 3 && STBIR_FILTER_CATMULLROM == 4 && STBIR_FILTER_MITCHELL == 5;
}
CHECK("STBIR_TYPE_UINT8, STBIR_TYPE_UINT8_SRGB, STBIR_TYPE_UINT8_SRGB_ALPHA, STBIR_TYPE_UINT16, STBIR_TYPE_FLOAT, STBIR_TYPE_HALF_FLOAT") {
    STBIR_RESIZE resize = start(1, 1);
    stbir_set_datatypes(&resize, STBIR_TYPE_UINT8, STBIR_TYPE_UINT16);
    if (!stbir_resize_extended(&resize) || *(unsigned short *)bytes != 25700) return 0;
    stbir_set_datatypes(&resize, STBIR_TYPE_UINT8, STBIR_TYPE_HALF_FLOAT);
    return stbir_resize_extended(&resize) && *(unsigned short *)bytes / 256 == 0x36 &&
           STBIR_TYPE_UINT8_SRGB == 1 && STBIR_TYPE_UINT8_SRGB_ALPHA == 2 && STBIR_TYPE_FLOAT == 4;
}
CHECK("STBIR_RESIZE, stbir_resize_init, stbir_resize_extended") {
    STBIR_RESIZE resize = start(1, 1);
    return stbir_resize_extended(&resize) && bytes[0] == 100;
}
CHECK("stbir_set_datatypes") {
    STBIR_RESIZE resize = start(1, 1);
    stbir_set_buffer_ptrs(&resize, dots, 0, values, 0);
    stbir_set_datatypes(&resize, STBIR_TYPE_UINT8, STBIR_TYPE_FLOAT);
    return stbir_resize_extended(&resize) && near(values[0], 100 / 255.0);
}
CHECK("stbir_set_pixel_callbacks, stbir_set_user_data, stbir_input_callback, stbir_output_callback") {
    stbir_input_callback *input = input_row;
    stbir_output_callback *output = output_row;
    int sum = 0;
    STBIR_RESIZE resize = start(2, 2);
    stbir_set_pixel_callbacks(&resize, input, output);
    stbir_set_user_data(&resize, &sum);
    rows = 0;
    return stbir_resize_extended(&resize) && rows == 2 && sum == 0 + 50 + 0 + 1;
}
CHECK("stbir_set_buffer_ptrs") {
    static const unsigned char other[] = {8, 8, 8, 8};
    STBIR_RESIZE resize = start(1, 1);
    stbir_set_buffer_ptrs(&resize, other, 0, bytes + 5, 0);
    return stbir_resize_extended(&resize) && bytes[5] == 8;
}
CHECK("stbir_set_pixel_layouts, STBIR_BGR") {
    static const unsigned char color[] = {1, 2, 3};
    STBIR_RESIZE resize;
    stbir_resize_init(&resize, color, 1, 1, 0, bytes, 1, 1, 0, STBIR_RGB, STBIR_TYPE_UINT8);
    return stbir_set_pixel_layouts(&resize, STBIR_RGB, STBIR_BGR) && stbir_resize_extended(&resize) && bytes[0] == 3 && bytes[2] == 1;
}
CHECK("stbir_set_edgemodes, stbir_set_filters") {
    STBIR_RESIZE resize = start(4, 4);
    return stbir_set_edgemodes(&resize, STBIR_EDGE_CLAMP, STBIR_EDGE_CLAMP) &&
           stbir_set_filters(&resize, STBIR_FILTER_BOX, STBIR_FILTER_BOX) && stbir_resize_extended(&resize) &&
           bytes[1] == 0 && bytes[2] == 100;
}
CHECK("stbir_set_filter_callbacks, STBIR_FILTER_OTHER") {
    STBIR_RESIZE resize = start(4, 4);
    return stbir_set_filter_callbacks(&resize, box, half, box, half) && STBIR_FILTER_OTHER == 7 &&
           stbir_resize_extended(&resize) && bytes[0] == 0 && bytes[3] == 100;
}
CHECK("stbir_set_pixel_subrect") {
    STBIR_RESIZE resize = start(2, 2);
    bytes[1] = 7;
    return stbir_set_pixel_subrect(&resize, 0, 1, 1, 1) && stbir_resize_extended(&resize) && bytes[0] == 200 && bytes[1] == 7;
}
CHECK("stbir_set_input_subrect") {
    STBIR_RESIZE resize = start(1, 1);
    return stbir_set_input_subrect(&resize, 0, 0.5, 0.5, 1) && stbir_resize_extended(&resize) && bytes[0] > 150;
}
CHECK("stbir_set_output_pixel_subrect") {
    STBIR_RESIZE resize = start(2, 2);
    bytes[0] = 7;
    return stbir_set_output_pixel_subrect(&resize, 1, 1, 1, 1) && stbir_resize_extended(&resize) && bytes[0] == 7;
}
CHECK("stbir_set_non_pm_alpha_speed_over_quality") {
    static const unsigned char color[] = {10, 20, 30, 255};
    STBIR_RESIZE resize;
    stbir_resize_init(&resize, color, 1, 1, 0, bytes, 1, 1, 0, STBIR_RGBA, STBIR_TYPE_UINT8);
    return stbir_set_non_pm_alpha_speed_over_quality(&resize, 1) && stbir_resize_extended(&resize) && bytes[1] == 20 && bytes[3] == 255;
}
CHECK("stbir_build_samplers, stbir_free_samplers") {
    STBIR_RESIZE resize = start(1, 1);
    if (!stbir_build_samplers(&resize) || !resize.samplers || !stbir_resize_extended(&resize)) return 0;
    stbir_free_samplers(&resize);
    return !resize.samplers && bytes[0] == 100;
}
CHECK("stbir_build_samplers_with_splits, stbir_resize_extended_split") {
    static unsigned char big[64 * 64], small[32 * 32];
    for (int i = 0; i < 64 * 64; i++) big[i] = 60;
    STBIR_RESIZE resize;
    stbir_resize_init(&resize, big, 64, 64, 0, small, 32, 32, 0, STBIR_1CHANNEL, STBIR_TYPE_UINT8);
    int splits = stbir_build_samplers_with_splits(&resize, 2);
    for (int i = 0; i < splits; i++)
        if (!stbir_resize_extended_split(&resize, i, 1)) return 0;
    stbir_free_samplers(&resize);
    return splits >= 1 && small[0] == 60 && small[32 * 32 - 1] == 60;
}
