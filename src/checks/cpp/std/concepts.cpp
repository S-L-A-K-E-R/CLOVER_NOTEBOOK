#include <concepts>
#include <memory>
#include <stdexcept>
#include <string>
using namespace std;

template <integral T> static int kind(T) { return 1; }
template <floating_point T> static int kind(T) { return 2; }
static int kind(convertible_to<string> auto) { return 3; }
CHECK("concepts: choosing a function") {
    return kind(whole(1)) == 1 && kind(num(1)) == 2 && kind(str("x")) == 3;
}
CHECK("same_as, derived_from, convertible_to, common_reference_with, common_with, integral, signed_integral, unsigned_integral, floating_point") {
    static_assert(same_as<int, signed> && derived_from<invalid_argument, exception> && convertible_to<int, double> && !convertible_to<string, int> && common_reference_with<int &, const int &> && common_with<int, long> &&
                  integral<char> && signed_integral<int> && !signed_integral<unsigned> && unsigned_integral<unsigned> && floating_point<float>);
    return whole(1);
}
CHECK("assignable_from, swappable, swappable_with, destructible, constructible_from, default_initializable, move_constructible, copy_constructible") {
    using Only = unique_ptr<int>;
    static_assert(assignable_from<int &, int> && swappable<int> && swappable_with<int &, int &> && destructible<int> && constructible_from<string, const char *> && default_initializable<int> && move_constructible<Only> &&
                  !copy_constructible<Only>);
    return whole(1);
}
CHECK("equality_comparable, equality_comparable_with, totally_ordered, totally_ordered_with, movable, copyable, semiregular, regular") {
    using Only = unique_ptr<int>;
    static_assert(equality_comparable<int> && equality_comparable_with<int, long> && totally_ordered<int> && totally_ordered_with<int, long> && movable<Only> && !copyable<Only> && semiregular<int> && regular<string>);
    return whole(1);
}
CHECK("invocable, regular_invocable, predicate, relation, equivalence_relation, strict_weak_order") {
    using Test = bool (*)(int, int);
    static_assert(invocable<Test, int, int> && !invocable<Test> && regular_invocable<Test, int, int> && predicate<Test, int, int> && relation<Test, int, int> && equivalence_relation<Test, int, int> && strict_weak_order<Test, int, int>);
    return whole(1);
}
