#include <stddef.h>

struct Mixed { char first; double second; };
CHECK("size_t") { return (size_t)-1 > 0 && sizeof(size_t) == sizeof(sizeof(int)); }
CHECK("ptrdiff_t") {
    int values[8];
    ptrdiff_t distance = &values[1] - &values[6];
    return distance == -5;
}
CHECK("max_align_t") { return _Alignof(max_align_t) >= _Alignof(long double); }
CHECK("wchar_t") { return (wchar_t)0x1F340 == L'🍀'; }
CHECK("NULL") {
    int *pointer = NULL;
    return !pointer;
}
CHECK("offsetof") { return offsetof(struct Mixed, first) == 0 && offsetof(struct Mixed, second) == 8; }
