#include <stddef.h>
#include <stdlib.h>
#include <string.h>

/* Whether a result has a type. */
#define HAS_TYPE(type, value) _Generic((value), type: 1, default: 0)

static int calls;
static void count(void) { calls++; }
static int compare(const void *a, const void *b) { return *(const int *)a - *(const int *)b; }

CHECK("call_once, once_flag, ONCE_FLAG_INIT") {
    static once_flag once = ONCE_FLAG_INIT;
    call_once(&once, count);
    call_once(&once, count);
    return calls == 1;
}
CHECK("free_sized, free_aligned_sized") {
    void *memory = malloc(100), *aligned = aligned_alloc(64, 128);
    int found = memory && aligned;
    free_sized(memory, 100);
    free_aligned_sized(aligned, 64, 128);
    return found;
}
CHECK("memalignment") {
    alignas(64) char bytes[65];
    return memalignment(bytes) >= 64 && memalignment(bytes + 1) == 1 && !memalignment(nullptr);
}
CHECK("strfromd, strfromf, strfroml") {
    char text[32];
    return strfromd(text, sizeof text, "%.2f", num(3.14159)) == 4 && same(text, "3.14") &&
           strfromf(text, sizeof text, "%g", numf(0.5f)) == 3 && same(text, "0.5") &&
           strfroml(text, sizeof text, "%g", numl(2.5L)) == 3 && same(text, "2.5");
}
CHECK("strtol: 0b") {
    return strtol(str("0b101"), NULL, 0) == 5 && strtoul(str("101"), NULL, 2) == 5 && strtoll(str("-0B11"), NULL, 0) == -3 &&
           strtoull(str("0b11"), NULL, 2) == 3;
}
CHECK("bsearch: keeps const") {
    static const int sorted[] = {1, 3, 5};
    int key = 3, own[] = {1, 3, 5};
    return bsearch(&key, sorted, 3, sizeof(int), compare) == sorted + 1 &&
           HAS_TYPE(const void *, bsearch(&key, sorted, 3, sizeof(int), compare)) &&
           HAS_TYPE(void *, bsearch(&key, own, 3, sizeof(int), compare));
}
CHECK("__STDC_VERSION_STDLIB_H__") { return __STDC_VERSION_STDLIB_H__ >= 202311L; }
