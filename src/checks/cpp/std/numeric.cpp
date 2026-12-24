#include <numeric>
#include <functional>
#include <iterator>
#include <vector>
using namespace std;

using Ints = vector<int>;
CHECK("accumulate, reduce") {
    Ints a = {1, 2, (int)whole(3)};
    return accumulate(a.begin(), a.end(), 10) == 16 && accumulate(a.begin(), a.end(), 1, multiplies()) == 6 && reduce(a.begin(), a.end()) == 6;
}
CHECK("inner_product, transform_reduce") {
    Ints a = {1, 2, (int)whole(3)}, b = {4, 5, 6};
    return inner_product(a.begin(), a.end(), b.begin(), 0) == 32 && transform_reduce(a.begin(), a.end(), b.begin(), 1) == 33 &&
           transform_reduce(a.begin(), a.end(), 0, plus(), [](int x) { return x * x; }) == 14;
}
CHECK("partial_sum, inclusive_scan, exclusive_scan, transform_inclusive_scan, transform_exclusive_scan") {
    Ints a = {1, 2, (int)whole(3)}, b(3), c(3), d(3), e(3), f(3);
    partial_sum(a.begin(), a.end(), b.begin()), inclusive_scan(a.begin(), a.end(), c.begin()), exclusive_scan(a.begin(), a.end(), d.begin(), 10);
    transform_inclusive_scan(a.begin(), a.end(), e.begin(), plus(), negate()), transform_exclusive_scan(a.begin(), a.end(), f.begin(), 0, plus(), negate());
    return b == Ints{1, 3, 6} && c == b && d == Ints{10, 11, 13} && e == Ints{-1, -3, -6} && f == Ints{0, -1, -3};
}
CHECK("adjacent_difference, iota") {
    Ints a(4), b(4);
    iota(a.begin(), a.end(), whole(5)), adjacent_difference(a.begin(), a.end(), b.begin());
    return a == Ints{5, 6, 7, 8} && b == Ints{5, 1, 1, 1};
}
CHECK("ranges::iota, ranges::iota_result") {
    Ints a(3);
    ranges::iota_result<Ints::iterator, int> result = ranges::iota(a, (int)whole(7));
    return a == Ints{7, 8, 9} && result.value == 10;
}
CHECK("gcd, lcm, midpoint") {
    return gcd(whole(12), 18) == 6 && lcm(whole(4), 6) == 12 && midpoint((int)whole(2147483647), 2147483645) == 2147483646 && midpoint(num(1), 2.0) == 1.5;
}
CHECK("saturating_add, saturating_sub, saturating_mul, saturating_div, saturating_cast") {
    // standard: c++26
    return saturating_add((unsigned char)whole(200), (unsigned char)100) == 255 && saturating_sub(5u, 7u) == 0 && saturating_mul((int)whole(1 << 30), 4) == 2147483647 &&
           saturating_div((int)whole(-2147483648ll), -1) == 2147483647 && saturating_cast<signed char>(whole(1000)) == 127;
}
