#include <stddef.h>

/* Whether a result has a type. */
#define HAS_TYPE(type, value) _Generic((value), type: 1, default: 0)

static int sign(int x) {
    if (x > 0) return 1;
    if (x <= 0) return x < 0 ? -1 : 0;
    unreachable();
}
CHECK("nullptr_t") {
    nullptr_t nothing = nullptr;
    int *pointer = nothing;
    return HAS_TYPE(nullptr_t, nullptr) && !pointer;
}
CHECK("unreachable") { return sign((int)whole(5)) == 1 && sign((int)whole(-5)) == -1 && sign((int)whole(0)) == 0; }
CHECK("__STDC_VERSION_STDDEF_H__") { return __STDC_VERSION_STDDEF_H__ >= 202311L; }
