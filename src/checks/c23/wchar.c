#include <stdlib.h>
#include <wchar.h>

/* Whether a result has a type. */
#define HAS_TYPE(type, value) _Generic((value), type: 1, default: 0)

CHECK("wcstol: 0b") {
    return wcstol(L"0b101", NULL, 0) == 5 && wcstoul(L"101", NULL, 2) == 5 && wcstoll(L"-0B11", NULL, 0) == -3 &&
           wcstoull(L"0b11", NULL, 2) == 3;
}
CHECK("wprintf: %b") {
    wchar_t text[32];
    return swprintf(text, 32, L"%#b", 5u) == 5 && !wcscmp(text, L"0b101");
}
CHECK("wscanf: %b") {
    unsigned value;
    return swscanf(L"110", L"%b", &value) == 1 && value == 6;
}
CHECK("wcschr: keeps const") {
    const wchar_t *text = L"one,two";
    wchar_t own[] = L"one,two";
    return HAS_TYPE(const wchar_t *, wcschr(text, L',')) && HAS_TYPE(wchar_t *, wcschr(own, L',')) && wcschr(text, L',') == text + 3;
}
CHECK("wcsrchr: keeps const") {
    const wchar_t *text = L"one,two";
    wchar_t own[] = L"one,two";
    return HAS_TYPE(const wchar_t *, wcsrchr(text, L'o')) && HAS_TYPE(wchar_t *, wcsrchr(own, L'o')) && wcsrchr(text, L'o') == text + 6;
}
CHECK("wcspbrk: keeps const") {
    const wchar_t *text = L"one,two";
    wchar_t own[] = L"one,two";
    return HAS_TYPE(const wchar_t *, wcspbrk(text, L",;")) && HAS_TYPE(wchar_t *, wcspbrk(own, L",;")) && wcspbrk(text, L",;") == text + 3;
}
CHECK("wcsstr: keeps const") {
    const wchar_t *text = L"one,two";
    wchar_t own[] = L"one,two";
    return HAS_TYPE(const wchar_t *, wcsstr(text, L"two")) && HAS_TYPE(wchar_t *, wcsstr(own, L"two")) && wcsstr(text, L"two") == text + 4;
}
CHECK("wmemchr: keeps const") {
    const wchar_t *text = L"one,two";
    wchar_t own[] = L"one,two";
    return HAS_TYPE(const wchar_t *, wmemchr(text, L'n', 7)) && HAS_TYPE(wchar_t *, wmemchr(own, L'n', 7)) && wmemchr(text, L'n', 7) == text + 1;
}
CHECK("__STDC_VERSION_WCHAR_H__") { return __STDC_VERSION_WCHAR_H__ >= 202311L; }
