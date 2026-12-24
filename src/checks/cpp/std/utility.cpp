#include <utility>
#include <string>
#include <tuple>
using namespace std;

enum class Color : short { red = 1, blue = 5 };
struct Both {
    pair<string, string> parts;
    Both() : parts(piecewise_construct, forward_as_tuple(2, 'a'), forward_as_tuple("b")) {}
};
template <class T> static int kind(T &&value) {
    return is_lvalue_reference_v<decltype(forward<T>(value))> ? 1 : 2;
}
CHECK("pair, make_pair, piecewise_construct, piecewise_construct_t") {
    pair<int, string> a(whole(1), "x"), b = make_pair(1, "y");
    auto [number, text] = b;
    static_assert(is_same_v<decltype(piecewise_construct), const piecewise_construct_t>);
    return a < b && a.second == "x" && number == 1 && text == "y" && Both().parts == pair<string, string>("aa", "b") && get<0>(a) == 1;
}
CHECK("swap, exchange, move, forward, as_const, move_if_noexcept") {
    string a = str("a text too long to be stored in place"), b;
    swap(a, b);
    string c = std::move(b), d = exchange(c, "new"), e = move_if_noexcept(d);
    int x = 1;
    static_assert(is_same_v<decltype(as_const(x)), const int &>);
    return a.empty() && b.empty() && c == "new" && e.size() == 37 && d.empty() && kind(x) == 1 && kind(5) == 2;
}
CHECK("cmp_equal, cmp_not_equal, cmp_less, cmp_less_equal, cmp_greater, cmp_greater_equal, in_range") {
    int a = whole(-1);
    unsigned b = 1;
    return cmp_less(a, b) && cmp_less_equal(a, b) && !cmp_greater(a, b) && !cmp_greater_equal(a, b) && !cmp_equal(a, ~0u) && cmp_not_equal(a, ~0u) && !in_range<unsigned char>(a) && in_range<short>(b);
}
template <size_t... I> static int sum_of(index_sequence<I...>) { return (0 + ... + (int)I); }
CHECK("integer_sequence, index_sequence, make_integer_sequence, make_index_sequence, index_sequence_for") {
    static_assert(is_same_v<make_integer_sequence<int, 3>, integer_sequence<int, 0, 1, 2>> && index_sequence_for<int, char>::size() == 2);
    return sum_of(make_index_sequence<5>()) == 10 && whole(1);
}
CHECK("to_underlying, unreachable, forward_like, declval") {
    int x = whole(5);
    static_assert(is_same_v<decltype(forward_like<const int &>(x)), const int &> && is_same_v<decltype(declval<string>().size()), size_t>);
    if (x != 5) unreachable();
    return to_underlying(Color(x)) == 5;
}
CHECK("in_place, in_place_t, in_place_type, in_place_type_t, in_place_index, in_place_index_t, basic_common_reference") {
    static_assert(is_same_v<decltype(in_place), const in_place_t> && is_same_v<decltype(in_place_type<int>), const in_place_type_t<int>> && is_same_v<decltype(in_place_index<2>), const in_place_index_t<2>> &&
                  is_same_v<basic_common_reference<pair<int, int>, pair<long, long>, type_identity_t, type_identity_t>::type, pair<long, long>>);
    return whole(1);
}
CHECK("constant_wrapper, cw") {
    // standard: c++26
    auto five = cw<2> + cw<3>;
    static_assert(five == 5 && is_same_v<remove_cvref_t<decltype(cw<1>)>, constant_wrapper<1>>);
    return whole(1);
}
