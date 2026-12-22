#include <stdckdint.h>
#include <limits.h>

CHECK("ckd_add, ckd_sub, ckd_mul") {
    int result;
    return !ckd_add(&result, (int)whole(2), 3) && result == 5 && ckd_add(&result, INT_MAX, (int)whole(1)) && result == INT_MIN &&
           !ckd_sub(&result, (int)whole(2), 3) && result == -1 && ckd_sub(&result, INT_MIN, (int)whole(1)) &&
           !ckd_mul(&result, (int)whole(6), 7) && result == 42 && ckd_mul(&result, INT_MAX, (int)whole(2));
}
