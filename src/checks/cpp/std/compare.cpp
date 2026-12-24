#include <compare>
#include <string>
using namespace std;

struct Version {
    int major, minor;
    auto operator<=>(const Version &) const = default;
};
CHECK("strong_ordering, weak_ordering, partial_ordering") {
    Version a = {1, (int)whole(5)}, b = {2, 0};
    strong_ordering numbers = 1 <=> whole(2);
    partial_ordering unknown = num(0) / num(0) <=> 1.0;
    weak_ordering loose = numbers;
    return a < b && b >= a && a == a && (a <=> b) < 0 && numbers == strong_ordering::less && unknown == partial_ordering::unordered && loose == weak_ordering::less;
}
CHECK("is_eq, is_neq, is_lt, is_lteq, is_gt, is_gteq") {
    auto less = 1 <=> whole(2);
    return !is_eq(less) && is_neq(less) && is_lt(less) && is_lteq(less) && !is_gt(less) && !is_gteq(less);
}
CHECK("compare_three_way, three_way_comparable, three_way_comparable_with, compare_three_way_result, compare_three_way_result_t, common_comparison_category, common_comparison_category_t") {
    static_assert(three_way_comparable<int> && three_way_comparable_with<int, long> && is_same_v<compare_three_way_result<int>::type, strong_ordering> &&
                  is_same_v<compare_three_way_result_t<double>, partial_ordering> && is_same_v<common_comparison_category<strong_ordering, weak_ordering>::type, weak_ordering> &&
                  is_same_v<common_comparison_category_t<strong_ordering, partial_ordering>, partial_ordering>);
    return compare_three_way()(string("a"), string(str("b"))) < 0;
}
CHECK("strong_order, weak_order, partial_order, compare_strong_order_fallback, compare_weak_order_fallback, compare_partial_order_fallback") {
    double zero = num(0);
    return strong_order(-zero, zero) < 0 && weak_order(-zero, zero) == 0 && partial_order(1.0, zero + 2) < 0 && compare_strong_order_fallback(1, 2) < 0 && compare_weak_order_fallback(1, 1) == 0 &&
           compare_partial_order_fallback(3, 2) > 0;
}
