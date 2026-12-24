#include <errno.h>
#include <limits.h>
#include <locale.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

static int compare(const void *a, const void *b) { return *(const int *)a - *(const int *)b; }
static void goodbye(void) { puts("goodbye"); }
static void quickly(void) { puts("quickly"); }

/* Conversions */
CHECK("atoi, atol, atoll") {
    return atoi(str(" -42x")) == -42 && atol(str("70000")) == 70000 && atoll(str("-9000000000")) == -9000000000;
}
CHECK("atof") { return atof(str("-2.5e2x")) == -250; }
CHECK("strtod, strtof") {
    char *end;
    return strtod(str("1.5e3z"), &end) == 1500 && *end == 'z' && strtof(str("0x1.8p1"), 0) == 3 &&
           isinf(strtod(str("inf"), 0)) && isnan(strtod(str("nan"), 0));
}
CHECK("strtold") {
    char *end;
    return strtold(str("2.25"), &end) == 2.25L && !*end;
}
CHECK("strtol, strtoll") {
    char *end;
    if (strtol(str("-101z"), &end, 2) != -5 || *end != 'z' || strtol(str("0x1F"), 0, 0) != 31 || strtol(str("zz"), 0, 36) != 1295)
        return 0;
    errno = 0;
    return strtoll(str("-9223372036854775809"), 0, 10) == LLONG_MIN && errno == ERANGE;
}
CHECK("strtoul, strtoull") {
    return strtoul(str("4294967295"), 0, 10) == 4294967295UL && strtoull(str("18446744073709551615"), 0, 10) == ULLONG_MAX;
}

/* Memory */
CHECK("malloc, free") {
    int *values = (int *)malloc(1000 * sizeof *values);
    if (!values) return 0;
    for (int i = 0; i < 1000; i++) values[i] = i;
    int kept = values[0] == 0 && values[999] == 999;
    free(values);
    free(0);
    return kept && (uintptr_t)values % _Alignof(long double) == 0;
}
CHECK("malloc: 16 MB, and NULL when it cannot fit") {
    char *large = (char *)malloc(16 << 20);
    if (!large) return 0;
    large[(16 << 20) - 1] = 7;
    free(large);
    return !malloc(whole(3000000000));
}
CHECK("calloc") {
    char *values = (char *)calloc(100, 7);
    if (!values) return 0;
    for (int i = 0; i < 700; i++)
        if (values[i]) return 0;
    free(values);
    return 1;
}
CHECK("realloc") {
    char *text = (char *)malloc(4);
    strcpy(text, "abc");
    text = (char *)realloc(text, 100000);
    int kept = text && same(text, "abc");
    free(text);
    return kept;
}
CHECK("aligned_alloc") {
    void *memory = aligned_alloc(256, 512);
    int aligned = memory && (uintptr_t)memory % 256 == 0;
    free(memory);
    return aligned;
}

/* Sorting, arithmetic and random numbers */
CHECK("qsort") {
    int values[] = {5, -1, 9, 3, 3, 0};
    qsort(values, 6, sizeof *values, compare);
    int sorted[] = {-1, 0, 3, 3, 5, 9};
    return !memcmp(values, sorted, sizeof sorted);
}
CHECK("bsearch") {
    int values[] = {1, 4, 9, 16}, key = 9, missing = 5;
    return bsearch(&key, values, 4, sizeof *values, compare) == values + 2 && !bsearch(&missing, values, 4, sizeof *values, compare);
}
CHECK("abs, labs, llabs") { return abs(whole(-5)) == 5 && labs(whole(-6)) == 6 && llabs(whole(-9000000000)) == 9000000000; }
CHECK("div, ldiv, lldiv, div_t, ldiv_t, lldiv_t") {
    div_t a = div((int)whole(-7), 2);
    ldiv_t b = ldiv(whole(7), -2);
    lldiv_t c = lldiv(whole(9000000001), 2);
    return a.quot == -3 && a.rem == -1 && b.quot == -3 && b.rem == 1 && c.quot == 4500000000 && c.rem == 1;
}
CHECK("rand, srand, RAND_MAX") {
    srand(7);
    int first = rand(), second = rand();
    srand(7);
    return first == rand() && second == rand() && first != second && first >= 0 && first <= RAND_MAX && RAND_MAX >= 32767;
}

/* Programs start in the "C" locale, which only knows ASCII. The empty name picks
   the locale of the system, which is UTF-8 here. */
static int utf8(void) { return setlocale(LC_ALL, "") != 0; }
CHECK("mblen, MB_CUR_MAX") { return utf8() && MB_CUR_MAX == 4 && mblen(str("a"), 1) == 1 && mblen(str(""), 1) == 0; }
CHECK("mbtowc, wctomb") {
    wchar_t wide = 0;
    char bytes[8];
    return utf8() && mbtowc(&wide, str("é"), 2) == 2 && wide == 0xE9 && wctomb(bytes, wide) == 2 && !memcmp(bytes, "é", 2);
}
CHECK("mbstowcs, wcstombs") {
    wchar_t wide[8];
    char bytes[16];
    return utf8() && mbstowcs(wide, str("a🍀"), 8) == 2 && wide[1] == 0x1F340 && wcstombs(bytes, wide, 16) == 5 && same(bytes, "a🍀");
}

/* Leaving the program */
CHECK("exit, atexit") {
    // exits: 3
    // prints: goodbye
    atexit(goodbye);
    exit(3);
}
CHECK("EXIT_SUCCESS, EXIT_FAILURE") {
    // exits: 1
    if (EXIT_SUCCESS) return 0;
    exit(EXIT_FAILURE);
}
CHECK("_Exit") {
    // exits: 5
    atexit(goodbye);
    _Exit(5);
}
CHECK("quick_exit, at_quick_exit") {
    // exits: 6
    // prints: quickly
    atexit(goodbye);
    at_quick_exit(quickly);
    quick_exit(6);
}
CHECK("abort") {
    // traps: true
    abort();
}
CHECK("getenv") { return !getenv(str("CLOVER_MISSING")); }
CHECK("size_t, wchar_t, NULL") { return sizeof(size_t) == sizeof(sizeof 1) && (wchar_t)65 == L'A' && getenv("CLOVER_MISSING") == NULL; }
CHECK("system") { return system(0) != 0; }
