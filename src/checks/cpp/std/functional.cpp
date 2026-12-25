#include <functional>
#include <cstring>
#include <memory>
#include <string>
#include <vector>
using namespace std;

struct Counter {
    int value;
    int add(int x) const { return value + x; }
};
static int minus_all(int a, int b, int c) { return a - b - c; }

CHECK("function, bad_function_call") {
    function<int(int)> twice = [by = (int)whole(2)](int x) { return x * by; }, none;
    int result = twice(4);
    twice = [](int x) { return x + 1; };
    try { none(1); } catch (const bad_function_call &) { return result == 8 && twice(4) == 5 && !none; }
    return 0;
}
CHECK("move_only_function") {
    move_only_function<int()> a = [p = make_unique<int>(3)] { return *p; }, b = move(a), none;
    move_only_function<int(int) const> add = [by = (int)whole(2)](int x) { return x + by; };
    move_only_function<int(int, int, int) noexcept> less = [](int x, int y, int z) noexcept { return minus_all(x, y, z); };
    move_only_function<int() &&> once = [text = str("clover")] { return (int)strlen(text); };
    static_assert(!is_copy_constructible_v<move_only_function<int()>> && !is_invocable_v<decltype(once) &> && is_nothrow_invocable_v<decltype(less) &, int, int, int>);
    a = nullptr;
    return b() == 3 && !a && !none && none == nullptr && add(3) == 5 && less(9, 1, 2) == 6 && move(once)() == 6;
}
CHECK("bind, placeholders::_1, placeholders::_2, placeholders::_3, is_bind_expression, is_placeholder") {
    using namespace placeholders;
    auto turned = bind(minus_all, _2, _1, (int)whole(1));
    auto third = bind(minus_all, _3, _2, _1);
    static_assert(is_bind_expression<decltype(turned)>::value && is_bind_expression_v<decltype(turned)> && is_placeholder<decltype(_1)>::value == 1 && is_placeholder_v<decltype(_10)> == 10);
    return turned(2, 10) == 7 && third(1, 2, 9) == 6 && bind(minus_all, _4, _5, _6)(0, 0, 0, 9, 1, 1) == 7 && is_placeholder_v<decltype(_7)> + is_placeholder_v<decltype(_8)> + is_placeholder_v<decltype(_9)> == 24;
}
CHECK("bind_front, bind_back, not_fn") {
    return bind_front(minus_all, (int)whole(10), 1)(2) == 7 && bind_back(minus_all, 1, 2)(10) == 7 && not_fn([](int x) { return x > 3; })(2);
}
CHECK("invoke, invoke_r, mem_fn") {
    Counter a = {(int)whole(5)};
    return invoke(&Counter::add, a, 2) == 7 && invoke(&Counter::value, &a) == 5 && invoke(minus_all, 5, 1, 1) == 3 && invoke_r<long>(&Counter::add, a, 1) == 6l && mem_fn(&Counter::add)(a, 3) == 8;
}
CHECK("ref, cref, reference_wrapper") {
    int x = 1;
    vector<reference_wrapper<int>> all = {ref(x)};
    all[0].get() = whole(7);
    auto show = cref(x);
    static_assert(is_same_v<basic_common_reference<int, int, type_identity_t, type_identity_t>, basic_common_reference<int, int, type_identity_t, type_identity_t>>);
    return x == 7 && show == 7;
}
CHECK("plus, minus, multiplies, divides, modulus, negate") {
    int a = whole(7), b = 2;
    return plus()(a, b) == 9 && minus()(a, b) == 5 && multiplies<int>()(a, b) == 14 && divides()(a, b) == 3 && modulus()(a, b) == 1 && negate()(a) == -7;
}
CHECK("equal_to, not_equal_to, less, less_equal, greater, greater_equal, compare_three_way") {
    int a = whole(1), b = 2;
    return !equal_to()(a, b) && not_equal_to()(a, b) && less<int>()(a, b) && less_equal()(a, b) && !greater()(a, b) && !greater_equal()(a, b) && compare_three_way()(a, b) < 0;
}
CHECK("ranges::equal_to, ranges::not_equal_to, ranges::less, ranges::less_equal, ranges::greater, ranges::greater_equal") {
    int a = whole(1), b = 2;
    return !ranges::equal_to()(a, b) && ranges::not_equal_to()(a, b) && ranges::less()(a, b) && ranges::less_equal()(a, b) && !ranges::greater()(a, b) && !ranges::greater_equal()(a, b);
}
CHECK("logical_and, logical_or, logical_not, bit_and, bit_or, bit_xor, bit_not") {
    int a = whole(6), b = 3;
    return logical_and()(a, b) && logical_or()(a, 0) && !logical_not()(a) && bit_and()(a, b) == 2 && bit_or()(a, b) == 7 && bit_xor()(a, b) == 5 && bit_not()(a) == -7;
}
CHECK("hash") {
    return hash<int>()(whole(5)) == hash<int>()(5) && hash<string>()("ab") == hash<string_view>()("ab") && hash<double>()(1.5) != hash<double>()(2.5) && hash<nullptr_t>()(nullptr) == hash<nullptr_t>()(nullptr);
}
CHECK("identity") {
    return identity()(whole(4)) == 4;
}
CHECK("default_searcher, boyer_moore_searcher, boyer_moore_horspool_searcher") {
    string text = str("find the needle here"), word = "needle";
    auto found = [&](auto searcher) { return searcher(text.begin(), text.end()).first - text.begin(); };
    return found(default_searcher(word.begin(), word.end())) == 9 && found(boyer_moore_searcher(word.begin(), word.end())) == 9 && found(boyer_moore_horspool_searcher(word.begin(), word.end())) == 9;
}
