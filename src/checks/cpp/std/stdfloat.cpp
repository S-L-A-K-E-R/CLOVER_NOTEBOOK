#include <stdfloat>
#include <limits>
#include <type_traits>
using namespace std;

CHECK("float32_t, float64_t") {
    float64_t a = num(1.5);
    float32_t b = 2.5f;
    static_assert(sizeof b == 4 && numeric_limits<float32_t>::digits == 24 && sizeof a == 8 && numeric_limits<float64_t>::digits == 53);
    return a + b == 4;
}
CHECK("float128_t") {
    float128_t third = num(1) / float128_t(3);
    static_assert(sizeof third == 16 && numeric_limits<float128_t>::digits == 113 && is_floating_point_v<float128_t>);
    return third != num(1) / 3 && third * 3 == 1;
}
