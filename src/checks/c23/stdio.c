#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define PRINTS(expected, ...) (snprintf(text, sizeof text, __VA_ARGS__) == sizeof expected - 1 && !strcmp(text, expected))

CHECK("printf: %b %B") {
    char text[80];
    return PRINTS("101 0b101 0B101 00000101", "%b %#b %#B %08b", 5u, 5u, 5u, 5u) && PRINTS("[0011  ][][0]", "[%-6.4b][%.0b][%#b]", 3u, 0u, 0u);
}
CHECK("printf: %wN %wfN") {
    char text[80];
    /* Clang does not know these yet and warns, unless the format is not in the call. */
    return PRINTS("-7 9000000000 8", str("%w32d %w64d %wf8d"), (int32_t)-7, (int64_t)9'000'000'000, (int_fast8_t)8);
}
CHECK("scanf: %b, and 0b with %i") {
    unsigned binary;
    int number;
    return sscanf(str("1010 0b11"), "%b %i", &binary, &number) == 2 && binary == 10 && number == 3;
}
CHECK("scanf: %wN %wfN") {
    int64_t wide;
    int_fast16_t fast;
    return sscanf(str("-9000000000 12"), str("%w64d %wf16d"), &wide, &fast) == 2 && wide == -9'000'000'000 && fast == 12;
}
CHECK("printf: long double") {
    char text[80];
    return PRINTS("2.50 1.189731e+4932", "%.2Lf %Le", numl(2.5L), 1.18973149535723176508575932662800702e4932L);
}
CHECK("_PRINTF_NAN_LEN_MAX") {
    char text[80];
    return snprintf(text, sizeof text, "%f", -num(__builtin_nan(""))) <= _PRINTF_NAN_LEN_MAX;
}
CHECK("__STDC_VERSION_STDIO_H__") { return __STDC_VERSION_STDIO_H__ >= 202311L; }
