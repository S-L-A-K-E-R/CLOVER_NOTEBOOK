#include <stdfloat>
using namespace std;

CHECK("float32_t, float64_t") {
    float64_t a = num(1.5);
    float32_t b = 2.5f;
    return a + b == 4;
}
