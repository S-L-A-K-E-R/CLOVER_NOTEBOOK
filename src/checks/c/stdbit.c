#include <stdbit.h>

/* Run the generic macro and the version for each unsigned type. */
#define ALL(fn, uc, us, ui) \
    (fn((unsigned char)whole(20)) == (uc) && fn##_uc(whole(20)) == (uc) && fn##_us(whole(20)) == (us) && fn##_ui(whole(20)) == (ui) && \
     fn##_ul(whole(20)) == (sizeof(long) == 8 ? (ui) + ((ui) > 20 ? 32 : 0) : (ui)) && fn##_ull(whole(20)) == ((ui) > 20 ? (ui) + 32 : (ui)))

CHECK("__STDC_ENDIAN_NATIVE__, __STDC_ENDIAN_LITTLE__, __STDC_ENDIAN_BIG__") {
    return __STDC_ENDIAN_NATIVE__ == __STDC_ENDIAN_LITTLE__ && __STDC_ENDIAN_LITTLE__ != __STDC_ENDIAN_BIG__;
}
CHECK("stdc_leading_zeros, stdc_leading_zeros_uc, stdc_leading_zeros_us, stdc_leading_zeros_ui, stdc_leading_zeros_ul, stdc_leading_zeros_ull") {
    return ALL(stdc_leading_zeros, 3, 11, 27);
}
CHECK("stdc_leading_ones, stdc_leading_ones_uc, stdc_leading_ones_us, stdc_leading_ones_ui, stdc_leading_ones_ul, stdc_leading_ones_ull") {
    return ALL(stdc_leading_ones, 0, 0, 0);
}
CHECK("stdc_trailing_zeros, stdc_trailing_zeros_uc, stdc_trailing_zeros_us, stdc_trailing_zeros_ui, stdc_trailing_zeros_ul, stdc_trailing_zeros_ull") {
    return ALL(stdc_trailing_zeros, 2, 2, 2);
}
CHECK("stdc_trailing_ones, stdc_trailing_ones_uc, stdc_trailing_ones_us, stdc_trailing_ones_ui, stdc_trailing_ones_ul, stdc_trailing_ones_ull") {
    return ALL(stdc_trailing_ones, 0, 0, 0);
}
CHECK("stdc_first_leading_zero, stdc_first_leading_zero_uc, stdc_first_leading_zero_us, stdc_first_leading_zero_ui, stdc_first_leading_zero_ul, stdc_first_leading_zero_ull") {
    return ALL(stdc_first_leading_zero, 1, 1, 1);
}
CHECK("stdc_first_leading_one, stdc_first_leading_one_uc, stdc_first_leading_one_us, stdc_first_leading_one_ui, stdc_first_leading_one_ul, stdc_first_leading_one_ull") {
    return ALL(stdc_first_leading_one, 4, 12, 28);
}
CHECK("stdc_first_trailing_zero, stdc_first_trailing_zero_uc, stdc_first_trailing_zero_us, stdc_first_trailing_zero_ui, stdc_first_trailing_zero_ul, stdc_first_trailing_zero_ull") {
    return ALL(stdc_first_trailing_zero, 1, 1, 1);
}
CHECK("stdc_first_trailing_one, stdc_first_trailing_one_uc, stdc_first_trailing_one_us, stdc_first_trailing_one_ui, stdc_first_trailing_one_ul, stdc_first_trailing_one_ull") {
    return ALL(stdc_first_trailing_one, 3, 3, 3);
}
CHECK("stdc_count_zeros, stdc_count_zeros_uc, stdc_count_zeros_us, stdc_count_zeros_ui, stdc_count_zeros_ul, stdc_count_zeros_ull") {
    return ALL(stdc_count_zeros, 6, 14, 30);
}
CHECK("stdc_count_ones, stdc_count_ones_uc, stdc_count_ones_us, stdc_count_ones_ui, stdc_count_ones_ul, stdc_count_ones_ull") {
    return ALL(stdc_count_ones, 2, 2, 2);
}
CHECK("stdc_has_single_bit, stdc_has_single_bit_uc, stdc_has_single_bit_us, stdc_has_single_bit_ui, stdc_has_single_bit_ul, stdc_has_single_bit_ull") {
    return ALL(stdc_has_single_bit, 0, 0, 0);
}
CHECK("stdc_bit_width, stdc_bit_width_uc, stdc_bit_width_us, stdc_bit_width_ui, stdc_bit_width_ul, stdc_bit_width_ull") {
    return ALL(stdc_bit_width, 5, 5, 5);
}
CHECK("stdc_bit_floor, stdc_bit_floor_uc, stdc_bit_floor_us, stdc_bit_floor_ui, stdc_bit_floor_ul, stdc_bit_floor_ull") {
    return ALL(stdc_bit_floor, 16, 16, 16);
}
CHECK("stdc_bit_ceil, stdc_bit_ceil_uc, stdc_bit_ceil_us, stdc_bit_ceil_ui, stdc_bit_ceil_ul, stdc_bit_ceil_ull") {
    return stdc_bit_ceil(20u) == 32 && stdc_bit_ceil_uc(whole(20)) == 32 && stdc_bit_ceil_us(whole(20)) == 32 && stdc_bit_ceil_ui(whole(20)) == 32 && stdc_bit_ceil_ul(whole(20)) == 32 && stdc_bit_ceil_ull(whole(20)) == 32;
}
