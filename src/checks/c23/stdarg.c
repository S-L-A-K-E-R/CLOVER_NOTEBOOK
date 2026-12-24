#include <stdarg.h>

static int second(...) {
    va_list list;
    va_start(list);
    (void)va_arg(list, int);
    int value = va_arg(list, int);
    va_end(list);
    return value;
}
CHECK("va_start: one argument") { return second(1, 42) == 42; }
CHECK("__STDC_VERSION_STDARG_H__") { return __STDC_VERSION_STDARG_H__ >= 202311L; }
