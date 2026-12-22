#include <limits.h>

CHECK("CHAR_BIT") { return CHAR_BIT == 8; }
CHECK("SCHAR_MIN, SCHAR_MAX, UCHAR_MAX") {
    return SCHAR_MIN == -128 && SCHAR_MAX == 127 && (unsigned char)whole(-1) == UCHAR_MAX;
}
CHECK("CHAR_MIN, CHAR_MAX") { return (char)whole(CHAR_MIN - 1) == CHAR_MAX; }
CHECK("SHRT_MIN, SHRT_MAX, USHRT_MAX") {
    return (short)whole(SHRT_MAX + 1) == SHRT_MIN && (unsigned short)whole(-1) == USHRT_MAX;
}
CHECK("INT_MIN, INT_MAX, UINT_MAX") {
    return (int)whole(INT_MAX + 1LL) == INT_MIN && (unsigned)whole(-1) == UINT_MAX;
}
CHECK("LONG_MIN, LONG_MAX, ULONG_MAX") {
    return (unsigned long)LONG_MAX + 1 == (unsigned long)LONG_MIN && (unsigned long)whole(-1) == ULONG_MAX;
}
CHECK("LLONG_MIN, LLONG_MAX, ULLONG_MAX") {
    return (unsigned long long)LLONG_MAX + 1 == (unsigned long long)LLONG_MIN &&
           (unsigned long long)whole(-1) == ULLONG_MAX;
}
CHECK("MB_LEN_MAX") { return MB_LEN_MAX >= 4; }
