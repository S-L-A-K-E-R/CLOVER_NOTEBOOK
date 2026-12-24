#include <expected>
#include <string>
using namespace std;

static expected<int, string> half(int x) {
    if (x % 2) return unexpected("odd");
    return x / 2;
}
CHECK("expected, unexpected") {
    auto a = half(whole(8)), b = half(whole(3));
    expected<void, int> c;
    return a && *a == 4 && a.value() == 4 && !b.has_value() && b.error() == "odd" && b.value_or(7) == 7 && c.has_value() && b == unexpected<string>("odd");
}
CHECK("expected: and_then, transform, or_else, transform_error") {
    auto twice = half(whole(8)).and_then(half), failed = half(6).and_then(half);
    return twice == 2 && failed.error() == "odd" && half(4).transform([](int x) { return x + 1; }) == 3 && failed.or_else([](string) { return expected<int, string>(5); }) == 5 &&
           failed.transform_error([](string text) { return text.size(); }).error() == 3;
}
CHECK("bad_expected_access") {
    try { half(whole(1)).value(); } catch (const bad_expected_access<string> &e) { return e.error() == "odd"; }
    return 0;
}
CHECK("unexpect, unexpect_t") {
    expected<int, string> a(unexpect, 3, 'x'), b(unexpect_t{}, "b");
    return a.error() == "xxx" && b.error() == "b" && whole(1);
}
