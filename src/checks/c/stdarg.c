#include <stdarg.h>

static double total(int count, ...) {
    va_list list;
    va_start(list, count);
    double sum = 0;
    for (int i = 0; i < count; i++) sum += i % 2 ? va_arg(list, double) : va_arg(list, int);
    va_end(list);
    return sum;
}
static int twice(int count, ...) {
    va_list first, second;
    va_start(first, count);
    va_copy(second, first);
    int sum = va_arg(first, int) + va_arg(first, int);
    sum = sum * 10 + va_arg(second, int);
    va_end(second);
    va_end(first);
    return sum;
}
CHECK("va_list, va_start, va_arg, va_end") { return total(4, 1, 2.5, 3, 4.25) == 10.75; }
CHECK("va_copy") { return twice(2, 3, 4) == 73; }
