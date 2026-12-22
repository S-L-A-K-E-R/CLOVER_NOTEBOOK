#include <assert.h>

CHECK("assert") {
    // traps: true
    // errors: Assertion failed: whole(1) == 2
    assert(whole(1) == 1);
    assert(whole(1) == 2);
    return 1;
}
#define NDEBUG
#include <assert.h>
CHECK("NDEBUG") {
    int calls = 0;
    assert(calls++);
    return calls == 0;
}
CHECK("static_assert") {
    static_assert(sizeof(char) == 1, "char is one byte");
    return 1;
}
