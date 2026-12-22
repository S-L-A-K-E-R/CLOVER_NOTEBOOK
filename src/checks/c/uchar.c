#include <locale.h>
#include <string.h>
#include <uchar.h>

/* Programs start in the "C" locale, which only knows ASCII. The empty name picks
   the locale of the system, which is UTF-8 here. */
static int utf8(void) { return setlocale(LC_ALL, "") != 0; }

CHECK("char16_t, char32_t") {
    return sizeof(char16_t) == 2 && sizeof(char32_t) == 4 && u"🍀"[0] == 0xD83C && u"🍀"[1] == 0xDF40 && U"🍀"[0] == 0x1F340;
}
CHECK("mbrtoc16") {
    char16_t unit = 0;
    mbstate_t state = {0};
    if (!utf8() || mbrtoc16(&unit, str("é"), 2, &state) != 2 || unit != 0xE9) return 0;
    return mbrtoc16(&unit, str("🍀"), 4, &state) == 4 && unit == 0xD83C && mbrtoc16(&unit, str(""), 1, &state) == (size_t)-3 &&
           unit == 0xDF40;
}
CHECK("c16rtomb") {
    char bytes[8];
    mbstate_t state = {0};
    return utf8() && c16rtomb(bytes, 0xD83C, &state) == 0 && c16rtomb(bytes, 0xDF40, &state) == 4 && !memcmp(bytes, "🍀", 4);
}
CHECK("mbrtoc32") {
    char32_t point = 0;
    mbstate_t state = {0};
    return utf8() && mbrtoc32(&point, str("🍀"), 4, &state) == 4 && point == 0x1F340;
}
CHECK("c32rtomb") {
    char bytes[8];
    mbstate_t state = {0};
    return utf8() && c32rtomb(bytes, 0x1F340, &state) == 4 && !memcmp(bytes, "🍀", 4);
}
CHECK("mbstate_t, size_t") {
    mbstate_t state;
    memset(&state, 0, sizeof state);
    return mbrtoc32(0, str(""), 1, &state) == 0 && sizeof(size_t) == sizeof(sizeof 1);
}
