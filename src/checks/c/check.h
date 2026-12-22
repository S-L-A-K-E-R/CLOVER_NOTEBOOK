/* Shared by every check. It includes no C header, so a check still fails when
   the library it tests forgets a declaration.
   The value helpers hide constants from Clang. Without them it computes calls
   such as sqrt(4.0) while compiling and the library function never runs. */
#ifndef CLOVER_CHECK_H
#define CLOVER_CHECK_H
#define CHECK_VALUE __attribute__((noinline, unused)) static
CHECK_VALUE double num(double value) { return value; }
CHECK_VALUE float numf(float value) { return value; }
CHECK_VALUE long double numl(long double value) { return value; }
CHECK_VALUE long long whole(long long value) { return value; }
CHECK_VALUE const char *str(const char *value) { return value; }
CHECK_VALUE int near(double value, double expected) {
    double error = value - expected, size = expected;
    if (error < 0) error = -error;
    if (size < 0) size = -size;
    return error <= 2e-6 * (size > 1 ? size : 1);
}
CHECK_VALUE int same(const char *value, const char *expected) {
    if (!value) return 0;
    while (*value && *value == *expected) value++, expected++;
    return *value == *expected;
}
#endif
