#include <stdint.h>
#include <stddef.h>
#include <wchar.h>

/* Each signed maximum wraps to the minimum, and each unsigned one to zero. */
#define SIGNED(type, low, high) ((type)-1 < 0 && (type)whole((long long)((unsigned long long)high + 1)) == low && low == -high - 1)
#define UNSIGNED(type, high) ((type)-1 > 0 && (type)-1 == high && high > 0)

CHECK("int8_t, int16_t, int32_t, int64_t, INT8_MIN, INT8_MAX, INT16_MIN, INT16_MAX, INT32_MIN, INT32_MAX, INT64_MIN, INT64_MAX") {
    return SIGNED(int8_t, INT8_MIN, INT8_MAX) &&
           SIGNED(int16_t, INT16_MIN, INT16_MAX) &&
           SIGNED(int32_t, INT32_MIN, INT32_MAX) &&
           SIGNED(int64_t, INT64_MIN, INT64_MAX) &&
           sizeof(int8_t) == 1 && sizeof(int16_t) == 2 && sizeof(int32_t) == 4 && sizeof(int64_t) == 8;
}
CHECK("uint8_t, uint16_t, uint32_t, uint64_t, UINT8_MAX, UINT16_MAX, UINT32_MAX, UINT64_MAX") {
    return UNSIGNED(uint8_t, UINT8_MAX) &&
           UNSIGNED(uint16_t, UINT16_MAX) &&
           UNSIGNED(uint32_t, UINT32_MAX) &&
           UNSIGNED(uint64_t, UINT64_MAX);
}
CHECK("int_least8_t, int_least16_t, int_least32_t, int_least64_t, INT_LEAST8_MIN, INT_LEAST8_MAX, INT_LEAST16_MIN, INT_LEAST16_MAX, INT_LEAST32_MIN, INT_LEAST32_MAX, INT_LEAST64_MIN, INT_LEAST64_MAX") {
    return SIGNED(int_least8_t, INT_LEAST8_MIN, INT_LEAST8_MAX) &&
           SIGNED(int_least16_t, INT_LEAST16_MIN, INT_LEAST16_MAX) &&
           SIGNED(int_least32_t, INT_LEAST32_MIN, INT_LEAST32_MAX) &&
           SIGNED(int_least64_t, INT_LEAST64_MIN, INT_LEAST64_MAX) &&
           sizeof(int_least8_t) >= 1 && sizeof(int_least16_t) >= 2 && sizeof(int_least32_t) >= 4 && sizeof(int_least64_t) >= 8;
}
CHECK("uint_least8_t, uint_least16_t, uint_least32_t, uint_least64_t, UINT_LEAST8_MAX, UINT_LEAST16_MAX, UINT_LEAST32_MAX, UINT_LEAST64_MAX") {
    return UNSIGNED(uint_least8_t, UINT_LEAST8_MAX) &&
           UNSIGNED(uint_least16_t, UINT_LEAST16_MAX) &&
           UNSIGNED(uint_least32_t, UINT_LEAST32_MAX) &&
           UNSIGNED(uint_least64_t, UINT_LEAST64_MAX);
}
CHECK("int_fast8_t, int_fast16_t, int_fast32_t, int_fast64_t, INT_FAST8_MIN, INT_FAST8_MAX, INT_FAST16_MIN, INT_FAST16_MAX, INT_FAST32_MIN, INT_FAST32_MAX, INT_FAST64_MIN, INT_FAST64_MAX") {
    return SIGNED(int_fast8_t, INT_FAST8_MIN, INT_FAST8_MAX) &&
           SIGNED(int_fast16_t, INT_FAST16_MIN, INT_FAST16_MAX) &&
           SIGNED(int_fast32_t, INT_FAST32_MIN, INT_FAST32_MAX) &&
           SIGNED(int_fast64_t, INT_FAST64_MIN, INT_FAST64_MAX) &&
           sizeof(int_fast8_t) >= 1 && sizeof(int_fast16_t) >= 2 && sizeof(int_fast32_t) >= 4 && sizeof(int_fast64_t) >= 8;
}
CHECK("uint_fast8_t, uint_fast16_t, uint_fast32_t, uint_fast64_t, UINT_FAST8_MAX, UINT_FAST16_MAX, UINT_FAST32_MAX, UINT_FAST64_MAX") {
    return UNSIGNED(uint_fast8_t, UINT_FAST8_MAX) &&
           UNSIGNED(uint_fast16_t, UINT_FAST16_MAX) &&
           UNSIGNED(uint_fast32_t, UINT_FAST32_MAX) &&
           UNSIGNED(uint_fast64_t, UINT_FAST64_MAX);
}
CHECK("intptr_t, uintptr_t, INTPTR_MIN, INTPTR_MAX, UINTPTR_MAX") {
    int value = 3, *pointer = (int *)(uintptr_t)&value;
    return *pointer == 3 && SIGNED(intptr_t, INTPTR_MIN, INTPTR_MAX) && UNSIGNED(uintptr_t, UINTPTR_MAX);
}
CHECK("intmax_t, uintmax_t, INTMAX_MIN, INTMAX_MAX, UINTMAX_MAX") {
    return SIGNED(intmax_t, INTMAX_MIN, INTMAX_MAX) && UNSIGNED(uintmax_t, UINTMAX_MAX) && sizeof(intmax_t) == 8;
}
CHECK("PTRDIFF_MIN, PTRDIFF_MAX, SIZE_MAX") {
    return SIGNED(ptrdiff_t, PTRDIFF_MIN, PTRDIFF_MAX) && UNSIGNED(size_t, SIZE_MAX);
}
CHECK("SIG_ATOMIC_MIN, SIG_ATOMIC_MAX") { return SIG_ATOMIC_MIN <= 0 && SIG_ATOMIC_MAX >= 127; }
CHECK("WCHAR_MIN, WCHAR_MAX, WINT_MIN, WINT_MAX") {
    return WCHAR_MIN <= 0 && WCHAR_MAX >= 0x10FFFF && WINT_MIN <= 0 && WINT_MAX >= 0x10FFFF;
}
CHECK("INT8_C, INT16_C, INT32_C, INT64_C, INTMAX_C") {
    return INT8_C(-5) == -5 && INT16_C(300) == 300 && INT32_C(70000) == 70000 && INT64_C(9000000000) == 9000000000 &&
           sizeof(INT64_C(1)) == 8 && sizeof(INTMAX_C(1)) == 8;
}
CHECK("UINT8_C, UINT16_C, UINT32_C, UINT64_C, UINTMAX_C") {
    return UINT8_C(5) == 5 && UINT16_C(300) == 300 && UINT32_C(4000000000) == 4000000000 && UINT64_C(1) - 2 > 0 &&
           sizeof(UINT64_C(1)) == 8 && UINTMAX_C(1) - 2 > 0;
}
