#include <valarray>
using namespace std;

static bool is(const valarray<int> &a, initializer_list<int> b) {
    return a.size() == b.size() && (a == valarray<int>(b)).min();
}
CHECK("valarray") {
    valarray<int> a = {1, 2, (int)whole(3)}, b(10, 3);
    a[0] = 4;
    return is(a + b, {14, 12, 13}) && is(b * 2 - a, {16, 18, 17}) && a.sum() == 9 && a.max() == 4 && a.min() == 2 &&
           is(a.shift(1), {2, 3, 0}) && is(a.cshift(1), {2, 3, 4}) && is(a.apply([](int x) { return x * x; }), {16, 4, 9});
}
CHECK("slice, slice_array") {
    valarray<int> a = {0, 1, 2, 3, 4, 5};
    slice_array<int> column = a[slice(1, 2, 3)];
    bool read = is(column, {1, 4});
    column = 9;
    return read && is(a, {0, 9, 2, 3, 9, 5});
}
CHECK("gslice, gslice_array") {
    valarray<int> a = {0, 1, 2, 3, 4, 5};
    gslice corner(1, {2, 2}, {3, 1});
    gslice_array<int> part = a[corner];
    bool read = is(part, {1, 2, 4, 5});
    part = 0;
    return read && a.sum() == 3;
}
CHECK("mask_array, indirect_array") {
    valarray<int> a = {5, 1, 7, 2};
    mask_array<int> large = a[a > 4];
    large = 0;
    indirect_array<int> some = a[valarray<size_t>{3, 1}];
    bool read = is(some, {2, 1});
    some = 8;
    return read && is(a, {0, 8, 0, 8});
}
CHECK("abs, sqrt, exp, log, log10, pow") {
    valarray<double> a = {num(-4), 9};
    return near(abs(a)[0], 4) && near(sqrt(abs(a)).sum(), 5) && near(log(exp(a))[1], 9) &&
           near(log10(valarray{1000.0})[0], 3) && near(pow(a, 2.0)[0], 16);
}
CHECK("sin, cos, tan, asin, acos, atan, atan2, sinh, cosh, tanh") {
    valarray<double> a = {num(0.5)};
    return near(asin(sin(a))[0], 0.5) && near(acos(cos(a))[0], 0.5) && near(atan(tan(a))[0], 0.5) &&
           near(atan2(a, a)[0], 0.785398) && near((sinh(a) / cosh(a) / tanh(a))[0], 1);
}
CHECK("valarray: begin, end") {
    valarray<int> a = {1, 2, 3};
    int sum = 0;
    for (int x : a) sum += x;
    return sum == 6 && end(a) - begin(a) == 3;
}
