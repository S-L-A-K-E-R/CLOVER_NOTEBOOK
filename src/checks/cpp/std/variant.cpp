#include <variant>
#include <string>
using namespace std;

using Value = variant<int, double, string>;
CHECK("variant, get, get_if, holds_alternative") {
    Value a = (int)whole(3), b = str("text"), c(in_place_type<string>, 2, 'x');
    a = 2.5, c.emplace<0>(9);
    return a.index() == 1 && get<double>(a) == 2.5 && get<2>(b) == "text" && holds_alternative<int>(c) && !get_if<int>(&a) && *get_if<double>(&a) == 2.5 && c < a;
}
template <class... T> struct Choose : T... { using T::operator()...; };
CHECK("visit") {
    auto name = Choose{[](int) { return "int"; }, [](double) { return "double"; }, [](const string &text) { return text.c_str(); }};
    Value a = (int)whole(1), b = 1.5, c = str("own");
    return same(visit(name, a), "int") && same(visit(name, b), "double") && same(visit(name, c), "own") && visit([](auto &x, auto &y) { return sizeof x + sizeof y; }, a, b) == 12;
}
CHECK("bad_variant_access") {
    Value a = (int)whole(1);
    try { get<double>(a); } catch (const bad_variant_access &) { return 1; }
    return 0;
}
CHECK("monostate, variant_size, variant_size_v, variant_alternative, variant_alternative_t, variant_npos") {
    variant<monostate, int> a;
    static_assert(variant_size<Value>::value == 3 && variant_size_v<Value> == 3 && is_same_v<variant_alternative_t<1, Value>, double> && is_same_v<variant_alternative<0, Value>::type, int>);
    return a.index() == 0 && monostate() == monostate() && a.index() != variant_npos && whole(1);
}
