#include "unity.h"
#include <stdio.h>
#include <stdio_ext.h>

/* Each check runs small test functions and compares the numbers Unity counts.
   Its report is dropped, except where a check compares the text. */
static int before, after, reached;
void setUp(void) { before++; }
void tearDown(void) { after++; }
static char report[8192];
static int quietly(void (*test)(void), void (*second)(void)) {
    fflush(stdout);
    setvbuf(stdout, report, _IOFBF, sizeof report);
    UNITY_BEGIN();
    RUN_TEST(test);
    if (second) RUN_TEST(second);
    int failed = UNITY_END();
    __fpurge(stdout);
    setvbuf(stdout, 0, _IONBF, 0);
    return failed;
}
static int failures(void (*test)(void)) { return quietly(test, 0); }
#define PASS(name, ...) static void name(void) { __VA_ARGS__; reached = 1; }
#define FAIL(name, ...) static void name(void) { __VA_ARGS__; }
#define ONLY_FAILS(name) (failures(name) == 1)
#define PASSES(name) (reached = 0, failures(name) == 0 && reached)

PASS(basic_pass, TEST_ASSERT(1); TEST_ASSERT_TRUE(1); TEST_ASSERT_FALSE(0); TEST_ASSERT_UNLESS(0); TEST_ASSERT_NULL(0); TEST_ASSERT_NOT_NULL("x");
     TEST_ASSERT_EMPTY(""); TEST_ASSERT_NOT_EMPTY("x"))
FAIL(true_fail, TEST_ASSERT_TRUE(0))
FAIL(null_fail, TEST_ASSERT_NULL("x"))
CHECK("UNITY_BEGIN, UNITY_END, RUN_TEST, setUp, tearDown") {
    before = after = 0;
    return quietly(basic_pass, true_fail) == 1 && before == 2 && after == 2 && Unity.NumberOfTests == 2;
}
CHECK("TEST_ASSERT, TEST_ASSERT_TRUE, TEST_ASSERT_FALSE, TEST_ASSERT_UNLESS, TEST_ASSERT_NULL, TEST_ASSERT_NOT_NULL, TEST_ASSERT_EMPTY, TEST_ASSERT_NOT_EMPTY") {
    return PASSES(basic_pass) && ONLY_FAILS(true_fail) && ONLY_FAILS(null_fail);
}
FAIL(fails, TEST_FAIL())
FAIL(fails_message, TEST_FAIL_MESSAGE("a reason"))
static void ignored(void) { TEST_IGNORE(); }
static void ignored_message(void) { TEST_IGNORE_MESSAGE("later"); }
static void passes(void) { TEST_PASS(); }
static void messages(void) { TEST_MESSAGE("hello"); TEST_PASS_MESSAGE("done"); }
CHECK("TEST_FAIL, TEST_FAIL_MESSAGE, TEST_IGNORE, TEST_IGNORE_MESSAGE, TEST_PASS, TEST_PASS_MESSAGE, TEST_MESSAGE") {
    if (!ONLY_FAILS(fails) || !ONLY_FAILS(fails_message) || failures(passes) || failures(messages)) return 0;
    return !failures(ignored) && Unity.TestIgnores == 1 && !failures(ignored_message);
}
static void stops(void) {
    TEST_ASSERT_TRUE(0);
    reached = 1;
}
CHECK("TEST_ASSERT: ends the test when it fails") {
    reached = 0;
    return failures(stops) == 1 && !reached;
}
static void two_failures(void) {
    TEST_ASSERT_EQUAL_INT(1, 2);
    TEST_ASSERT_EQUAL_INT(3, 4);
}
CHECK("TEST_ASSERT_EQUAL_INT: reports the first failure") {
    // prints: check.c:58:two_failures:FAIL: Expected 1 Was 2
    UNITY_BEGIN();
    UnityDefaultTestRun(two_failures, "two_failures", 0);
    return Unity.TestFailures == 1;
}
#define EQUAL(kind) TEST_ASSERT_EQUAL_##kind(5, 5); TEST_ASSERT_NOT_EQUAL_##kind(5, 6)
PASS(equal_pass, EQUAL(INT); EQUAL(INT8); EQUAL(INT16); EQUAL(INT32); EQUAL(INT64); EQUAL(UINT); EQUAL(UINT8); EQUAL(UINT16); EQUAL(UINT32); EQUAL(UINT64);
     EQUAL(HEX8); EQUAL(HEX16); EQUAL(HEX32); EQUAL(HEX64); EQUAL(CHAR); TEST_ASSERT_EQUAL_HEX(5, 5); TEST_ASSERT_EQUAL(5, 5); TEST_ASSERT_NOT_EQUAL(5, 6))
FAIL(equal_fail, TEST_ASSERT_EQUAL_INT64(1LL << 40, 0))
FAIL(not_equal_fail, TEST_ASSERT_NOT_EQUAL_INT(5, 5))
CHECK("TEST_ASSERT_EQUAL, TEST_ASSERT_NOT_EQUAL, TEST_ASSERT_EQUAL_INT, TEST_ASSERT_NOT_EQUAL_INT, TEST_ASSERT_EQUAL_INT8, TEST_ASSERT_EQUAL_INT16, TEST_ASSERT_EQUAL_INT32, TEST_ASSERT_EQUAL_INT64, TEST_ASSERT_EQUAL_UINT, TEST_ASSERT_NOT_EQUAL_UINT, TEST_ASSERT_EQUAL_UINT8, TEST_ASSERT_EQUAL_UINT16, TEST_ASSERT_EQUAL_UINT32, TEST_ASSERT_EQUAL_UINT64, TEST_ASSERT_EQUAL_HEX, TEST_ASSERT_EQUAL_HEX8, TEST_ASSERT_EQUAL_HEX16, TEST_ASSERT_EQUAL_HEX32, TEST_ASSERT_EQUAL_HEX64, TEST_ASSERT_EQUAL_CHAR") {
    return PASSES(equal_pass) && ONLY_FAILS(equal_fail) && ONLY_FAILS(not_equal_fail);
}
PASS(order_pass, TEST_ASSERT_GREATER_THAN(1, 2); TEST_ASSERT_LESS_THAN(2, 1); TEST_ASSERT_GREATER_OR_EQUAL(2, 2); TEST_ASSERT_LESS_OR_EQUAL(2, 2);
     TEST_ASSERT_GREATER_THAN_UINT(1, 2); TEST_ASSERT_LESS_THAN_INT64(2, 1))
FAIL(order_fail, TEST_ASSERT_GREATER_THAN(2, 2))
CHECK("TEST_ASSERT_GREATER_THAN, TEST_ASSERT_LESS_THAN, TEST_ASSERT_GREATER_OR_EQUAL, TEST_ASSERT_LESS_OR_EQUAL") {
    return PASSES(order_pass) && ONLY_FAILS(order_fail);
}
PASS(within_pass, TEST_ASSERT_INT_WITHIN(2, 10, 12); TEST_ASSERT_UINT_WITHIN(2, 10, 8); TEST_ASSERT_HEX_WITHIN(1, 10, 9))
FAIL(within_fail, TEST_ASSERT_INT_WITHIN(2, 10, 13))
CHECK("TEST_ASSERT_INT_WITHIN, TEST_ASSERT_UINT_WITHIN, TEST_ASSERT_HEX_WITHIN") {
    return PASSES(within_pass) && ONLY_FAILS(within_fail);
}
PASS(bits_pass, TEST_ASSERT_BITS(0x0F, 0x05, 0xF5); TEST_ASSERT_BITS_HIGH(3, 7); TEST_ASSERT_BITS_LOW(8, 7); TEST_ASSERT_BIT_HIGH(2, 4); TEST_ASSERT_BIT_LOW(1, 4))
FAIL(bits_fail, TEST_ASSERT_BIT_HIGH(1, 4))
CHECK("TEST_ASSERT_BITS, TEST_ASSERT_BITS_HIGH, TEST_ASSERT_BITS_LOW, TEST_ASSERT_BIT_HIGH, TEST_ASSERT_BIT_LOW") {
    return PASSES(bits_pass) && ONLY_FAILS(bits_fail);
}
static const int numbers[] = {1, 2, 3}, others[] = {1, 2, 4}, fives[] = {5, 5, 5};
static const float decimals[] = {1, 2.5f};
static const double doubles[] = {1, 2.5};
static const char *const words[] = {"a", "b"};
PASS(text_pass, TEST_ASSERT_EQUAL_STRING("abc", "abc"); TEST_ASSERT_NOT_EQUAL_STRING("a", "b"); TEST_ASSERT_EQUAL_STRING_LEN("abX", "abY", 2);
     TEST_ASSERT_EQUAL_MEMORY(numbers, numbers, sizeof numbers); TEST_ASSERT_EQUAL_PTR(numbers, numbers); TEST_ASSERT_NOT_EQUAL_PTR(numbers, others))
FAIL(text_fail, TEST_ASSERT_EQUAL_STRING("abc", "abd"))
CHECK("TEST_ASSERT_EQUAL_STRING, TEST_ASSERT_NOT_EQUAL_STRING, TEST_ASSERT_EQUAL_STRING_LEN, TEST_ASSERT_EQUAL_MEMORY, TEST_ASSERT_EQUAL_PTR, TEST_ASSERT_NOT_EQUAL_PTR") {
    return PASSES(text_pass) && ONLY_FAILS(text_fail);
}
PASS(array_pass, TEST_ASSERT_EQUAL_INT_ARRAY(numbers, numbers, 3); TEST_ASSERT_EQUAL_HEX32_ARRAY(numbers, numbers, 3);
     TEST_ASSERT_EQUAL_STRING_ARRAY(words, words, 2); TEST_ASSERT_EQUAL_MEMORY_ARRAY(numbers, numbers, sizeof(int), 3);
     TEST_ASSERT_EACH_EQUAL_INT(5, fives, 3); TEST_ASSERT_INT_ARRAY_WITHIN(1, numbers, others, 3))
FAIL(array_fail, TEST_ASSERT_EQUAL_INT_ARRAY(numbers, others, 3))
CHECK("TEST_ASSERT_EQUAL_INT_ARRAY, TEST_ASSERT_EQUAL_HEX32_ARRAY, TEST_ASSERT_EQUAL_STRING_ARRAY, TEST_ASSERT_EQUAL_MEMORY_ARRAY, TEST_ASSERT_EACH_EQUAL_INT, TEST_ASSERT_INT_ARRAY_WITHIN") {
    return PASSES(array_pass) && ONLY_FAILS(array_fail);
}
PASS(float_pass, TEST_ASSERT_EQUAL_FLOAT(0.1f, 0.1f); TEST_ASSERT_NOT_EQUAL_FLOAT(1, 2); TEST_ASSERT_FLOAT_WITHIN(0.1f, 1, 1.05f);
     TEST_ASSERT_EQUAL_FLOAT_ARRAY(decimals, decimals, 2); TEST_ASSERT_FLOAT_IS_NAN(__builtin_nanf("")); TEST_ASSERT_FLOAT_IS_INF(__builtin_inff());
     TEST_ASSERT_FLOAT_IS_NEG_INF(-__builtin_inff()); TEST_ASSERT_FLOAT_IS_DETERMINATE(1); TEST_ASSERT_GREATER_THAN_FLOAT(1, 2); TEST_ASSERT_LESS_THAN_FLOAT(2, 1))
FAIL(float_fail, TEST_ASSERT_FLOAT_WITHIN(0.1f, 1, 1.2f))
CHECK("TEST_ASSERT_EQUAL_FLOAT, TEST_ASSERT_NOT_EQUAL_FLOAT, TEST_ASSERT_FLOAT_WITHIN, TEST_ASSERT_EQUAL_FLOAT_ARRAY, TEST_ASSERT_FLOAT_IS_NAN, TEST_ASSERT_FLOAT_IS_INF, TEST_ASSERT_FLOAT_IS_NEG_INF, TEST_ASSERT_FLOAT_IS_DETERMINATE, TEST_ASSERT_GREATER_THAN_FLOAT, TEST_ASSERT_LESS_THAN_FLOAT") {
    return PASSES(float_pass) && ONLY_FAILS(float_fail);
}
PASS(double_pass, TEST_ASSERT_EQUAL_DOUBLE(0.1, 0.1); TEST_ASSERT_NOT_EQUAL_DOUBLE(1, 2); TEST_ASSERT_DOUBLE_WITHIN(1e-9, 1, 1 + 1e-10);
     TEST_ASSERT_EQUAL_DOUBLE_ARRAY(doubles, doubles, 2); TEST_ASSERT_DOUBLE_IS_NAN(__builtin_nan("")); TEST_ASSERT_DOUBLE_IS_INF(__builtin_inf());
     TEST_ASSERT_DOUBLE_IS_NEG_INF(-__builtin_inf()); TEST_ASSERT_DOUBLE_IS_DETERMINATE(1); TEST_ASSERT_GREATER_THAN_DOUBLE(1, 2); TEST_ASSERT_LESS_THAN_DOUBLE(2, 1))
FAIL(double_fail, TEST_ASSERT_DOUBLE_WITHIN(1e-9, 1, 1 + 1e-8))
CHECK("TEST_ASSERT_EQUAL_DOUBLE, TEST_ASSERT_NOT_EQUAL_DOUBLE, TEST_ASSERT_DOUBLE_WITHIN, TEST_ASSERT_EQUAL_DOUBLE_ARRAY, TEST_ASSERT_DOUBLE_IS_NAN, TEST_ASSERT_DOUBLE_IS_INF, TEST_ASSERT_DOUBLE_IS_NEG_INF, TEST_ASSERT_DOUBLE_IS_DETERMINATE, TEST_ASSERT_GREATER_THAN_DOUBLE, TEST_ASSERT_LESS_THAN_DOUBLE") {
    return PASSES(double_pass) && ONLY_FAILS(double_fail);
}
static void with_message(void) { TEST_ASSERT_EQUAL_INT_MESSAGE(1, 2, "sizes differ"); }
CHECK("TEST_ASSERT_EQUAL_INT_MESSAGE") {
    // prints: check.c:122:with_message:FAIL: Expected 1 Was 2:sizes differ
    UNITY_BEGIN();
    UnityDefaultTestRun(with_message, "with_message", 0);
    return Unity.TestFailures == 1;
}
