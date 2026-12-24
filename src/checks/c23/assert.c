#include <assert.h>

struct point { int x, y; };
CHECK("assert: commas") {
    assert((struct point){1, (int)whole(2)}.y == 2);
    return 1;
}
CHECK("__STDC_VERSION_ASSERT_H__") { return __STDC_VERSION_ASSERT_H__ >= 202311L; }
