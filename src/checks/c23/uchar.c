#include <locale.h>
#include <uchar.h>

/* Whether a result has a type. */
#define HAS_TYPE(type, value) _Generic((value), type: 1, default: 0)

CHECK("char8_t") {
    const char8_t *text = u8"\u00E9";
    return HAS_TYPE(char8_t, u8"a"[0]) && HAS_TYPE(unsigned char, u8"a"[0]) && text[0] == 0xC3 && text[1] == 0xA9;
}
CHECK("mbrtoc8, c8rtomb") {
    mbstate_t state = {}, back = {};
    char8_t unit;
    char bytes[8];
    return setlocale(LC_CTYPE, "C.UTF-8") && mbrtoc8(&unit, str("\u00E9"), 2, &state) == 2 && unit == 0xC3 &&
           mbrtoc8(&unit, "", 0, &state) == (size_t)-3 && unit == 0xA9 && c8rtomb(bytes, 0xC3, &back) == 0 &&
           c8rtomb(bytes, 0xA9, &back) == 2 && bytes[0] == (char)0xC3 && bytes[1] == (char)0xA9;
}
CHECK("__STDC_VERSION_UCHAR_H__") { return __STDC_VERSION_UCHAR_H__ >= 202311L; }
