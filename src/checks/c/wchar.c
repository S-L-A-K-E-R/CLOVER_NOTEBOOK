#include <locale.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <wchar.h>

static wchar_t buffer[128];
static int equal(const wchar_t *a, const wchar_t *b) { return a && !wcscmp(a, b); }
static wchar_t *copy(const wchar_t *text) { return wcscpy(buffer, text); }
static FILE *stored(const char *text) {
    FILE *file = fopen("wide.txt", "w");
    if (!file || fputs(text, file) < 0 || fclose(file)) return 0;
    return fopen("wide.txt", "r");
}
#define CALL(name, function, type) \
    static int name(type target, const wchar_t *format, ...) { \
        va_list list; \
        va_start(list, format); \
        int count = function; \
        va_end(list); \
        return count; \
    }
CALL(call_vfwprintf, vfwprintf(target, format, list), FILE *)
CALL(call_vwprintf, vwprintf(format, list), int)
CALL(call_vswprintf, vswprintf(target, 128, format, list), wchar_t *)
CALL(call_vfwscanf, vfwscanf(target, format, list), FILE *)
CALL(call_vwscanf, vwscanf(format, list), int)
CALL(call_vswscanf, vswscanf(target, format, list), const wchar_t *)

/* Programs start in the "C" locale, which only knows ASCII. The empty name picks
   the locale of the system, which is UTF-8 here. */
__attribute__((constructor)) static void utf8(void) { setlocale(LC_ALL, ""); }

/* Terminal. A stream that has written wide text cannot go back to printf. */
CHECK("wprintf") {
    // prints: caf\u00e9 42
    return wprintf(L"%ls %d", L"caf\u00e9", 42) == 7;
}
CHECK("vwprintf") {
    // prints: 7
    return call_vwprintf(0, L"%d", 7) == 1;
}
CHECK("putwchar, putwc") {
    // prints: \u00e9a
    return putwchar(L'\u00e9') == L'\u00e9' && putwc(L'a', stdout) == L'a';
}
CHECK("getwchar, getwc") {
    // input: \u00e9b
    return getwchar() == L'\u00e9' && getwc(stdin) == L'b' && getwchar() == L'\n';
}
CHECK("wscanf") {
    // input: 42 clover
    int number = 0;
    wchar_t word[16] = L"";
    int count = wscanf(L"%d %15ls", &number, word);
    getwchar();
    return count == 2 && number == 42 && equal(word, L"clover");
}
CHECK("vwscanf") {
    // input: 9
    int number = 0, count = call_vwscanf(0, L"%d", &number);
    getwchar();
    return count == 1 && number == 9;
}

/* Files and formatting */
CHECK("fwprintf, vfwprintf") {
    FILE *file = fopen("wide.txt", "w");
    if (!file || fwprintf(file, L"%d ", 5) != 2 || call_vfwprintf(file, L"%ls", L"\u00e9") != 1 || fclose(file)) return 0;
    char text[8] = "";
    file = fopen("wide.txt", "r");
    return file && fgets(text, sizeof text, file) && !fclose(file) && same(text, "5 \u00e9");
}
CHECK("swprintf, vswprintf") {
    return swprintf(buffer, 128, L"%ls-%d", L"id", 9) == 4 && equal(buffer, L"id-9") && call_vswprintf(buffer, L"%.2f", 1.5) == 4 &&
           equal(buffer, L"1.50") && swprintf(buffer, 2, L"long") < 0;
}
CHECK("fwscanf, vfwscanf") {
    int a = 0, b = 0;
    FILE *file = stored("3 4");
    return file && fwscanf(file, L"%d", &a) == 1 && call_vfwscanf(file, L"%d", &b) == 1 && !fclose(file) && a == 3 && b == 4;
}
CHECK("swscanf, vswscanf") {
    int a = 0, b = 0;
    return swscanf(L"10,20", L"%d,%d", &a, &b) == 2 && a == 10 && b == 20 && call_vswscanf(L"ff", L"%x", &a) == 1 && a == 255;
}
CHECK("fgetwc, ungetwc") {
    FILE *file = stored("\u00e9b");
    return file && fgetwc(file) == L'\u00e9' && ungetwc(L'z', file) == L'z' && fgetwc(file) == L'z' && fgetwc(file) == L'b' &&
           fgetwc(file) == WEOF && !fclose(file);
}
CHECK("fputwc, fputws, fgetws") {
    FILE *file = fopen("wide.txt", "w");
    if (!file || fputwc(L'\u00e9', file) != L'\u00e9' || fputws(L"t\u00e9\n", file) < 0 || fclose(file)) return 0;
    file = fopen("wide.txt", "r");
    return file && fgetws(buffer, 128, file) && equal(buffer, L"\u00e9t\u00e9\n") && !fclose(file);
}
CHECK("fwide") {
    FILE *file = fopen("wide.txt", "w");
    return file && fwide(file, 0) == 0 && fwide(file, 1) > 0 && fwide(file, -1) > 0 && !fclose(file);
}

/* Strings */
CHECK("wcscat, wcsncat") {
    copy(L"ab");
    return wcscat(buffer, L"cd") == buffer && equal(buffer, L"abcd") && wcsncat(buffer, L"efgh", 2) == buffer && equal(buffer, L"abcdef");
}
CHECK("wcschr, wcsrchr") {
    copy(L"banana");
    return wcschr(buffer, L'a') == buffer + 1 && wcsrchr(buffer, L'a') == buffer + 5 && !wcschr(buffer, L'x');
}
CHECK("wcscmp, wcsncmp, wcscoll") {
    copy(L"abc");
    return !wcscmp(buffer, L"abc") && wcscmp(buffer, L"abd") < 0 && !wcsncmp(buffer, L"abd", 2) && wcsncmp(buffer, L"abd", 3) < 0 &&
           !wcscoll(buffer, L"abc") && wcscoll(buffer, L"abd") < 0;
}
CHECK("wcscpy, wcsncpy") {
    wchar_t part[6] = L"-----";
    return wcscpy(buffer, L"abc") == buffer && equal(buffer, L"abc") && wcsncpy(part, L"ab", 4) == part && !part[2] && !part[3] &&
           part[4] == L'-';
}
CHECK("wcslen") { return wcslen(copy(L"\u00e9t\u00e9")) == 3; }
CHECK("wcsspn, wcscspn") { return wcsspn(copy(L"112a3"), L"123") == 3 && wcscspn(copy(L"abc,d"), L",;") == 3; }
CHECK("wcspbrk, wcsstr") {
    copy(L"key=value");
    return wcspbrk(buffer, L"=:") == buffer + 3 && wcsstr(buffer, L"val") == buffer + 4 && !wcsstr(buffer, L"no");
}
CHECK("wcstok") {
    wchar_t *state;
    copy(L",a,,bc");
    return equal(wcstok(buffer, L",", &state), L"a") && equal(wcstok(0, L",", &state), L"bc") && !wcstok(0, L",", &state);
}
CHECK("wcsxfrm") {
    wchar_t text[8];
    return wcsxfrm(text, L"abc", 8) == 3 && equal(text, L"abc");
}
CHECK("wmemchr, wmemcmp") {
    copy(L"abc");
    return wmemchr(buffer, L'c', 3) == buffer + 2 && !wmemchr(buffer, L'c', 2) && !wmemcmp(buffer, L"abd", 2) &&
           wmemcmp(buffer, L"abd", 3) < 0;
}
CHECK("wmemcpy, wmemmove, wmemset") {
    copy(L"abcdef");
    if (wmemmove(buffer + 2, buffer, 4) != buffer + 2 || !equal(buffer, L"ababcd")) return 0;
    return wmemcpy(buffer, L"xy", 2) == buffer && equal(buffer, L"xyabcd") && wmemset(buffer + 1, L'z', 2) == buffer + 1 &&
           equal(buffer, L"xzzbcd");
}

/* Conversions */
CHECK("wcstod, wcstof") {
    wchar_t *end;
    return wcstod(copy(L"1.5e3z"), &end) == 1500 && *end == L'z' && wcstof(copy(L"0.5"), 0) == 0.5f;
}
CHECK("wcstold") { return wcstold(copy(L"2.25"), 0) == 2.25L; }
CHECK("wcstol, wcstoll, wcstoul, wcstoull") {
    return wcstol(copy(L"-101"), 0, 2) == -5 && wcstoll(copy(L"-9000000000"), 0, 10) == -9000000000 &&
           wcstoul(copy(L"ffffffff"), 0, 16) == 4294967295UL && wcstoull(copy(L"18446744073709551615"), 0, 10) == 18446744073709551615ULL;
}
CHECK("wcsftime") {
    time_t start = 0;
    return wcsftime(buffer, 128, L"%Y-%m-%d", gmtime(&start)) == 10 && equal(buffer, L"1970-01-01");
}
CHECK("btowc, wctob") { return btowc('a') == L'a' && btowc(EOF) == WEOF && wctob(L'a') == 'a' && wctob(0x1F340) == EOF; }
CHECK("mbsinit, mbstate_t") {
    mbstate_t state = {0};
    int first = mbsinit(&state) != 0;
    mbrlen(str("\u00e9"), 1, &state);
    return first && !mbsinit(&state) && mbsinit(0);
}
CHECK("mbrlen, mbrtowc, wcrtomb") {
    mbstate_t state = {0};
    wchar_t wide = 0;
    char bytes[8];
    return mbrlen(str("\u00e9"), 2, &state) == 2 && mbrtowc(&wide, str("\u00e9"), 2, &state) == 2 && wide == 0xE9 &&
           wcrtomb(bytes, wide, &state) == 2 && !memcmp(bytes, "\u00e9", 2) && mbrtowc(&wide, str("\xff"), 1, &state) == (size_t)-1;
}
CHECK("mbsrtowcs, wcsrtombs") {
    mbstate_t state = {0};
    const char *text = str("a\u00e9");
    char bytes[8];
    if (mbsrtowcs(buffer, &text, 128, &state) != 2 || text || !equal(buffer, L"a\u00e9")) return 0;
    const wchar_t *wide = buffer;
    return wcsrtombs(bytes, &wide, 8, &state) == 3 && !wide && same(bytes, "a\u00e9");
}
CHECK("size_t, wchar_t, wint_t, struct tm, NULL, WCHAR_MIN, WCHAR_MAX, WEOF") {
    struct tm date = {.tm_year = 70};
    return sizeof(size_t) == sizeof(sizeof 1) && (wchar_t)65 == L'A' && (wint_t)WEOF == WEOF && date.tm_year == 70 &&
           wcschr(copy(L"a"), L'b') == NULL && WCHAR_MIN <= 0 && WCHAR_MAX >= 0x10FFFF;
}
