#include <tuple>
#include <string>
using namespace std;

CHECK("tuple, make_tuple, get, tuple_cat, forward_as_tuple") {
    tuple<int, string, double> a((int)whole(1), "two", 3.5);
    auto b = tuple_cat(a, make_tuple('x'));
    get<0>(a) = 5;
    auto [x, y, z] = a;
    return x == 5 && y == "two" && z == 3.5 && get<3>(b) == 'x' && get<string>(b) == "two" && b != tuple_cat(a, tuple('x')) && forward_as_tuple(x, y) == tie(x, y);
}
CHECK("tie, ignore") {
    int a = whole(1), b = 2;
    string c;
    tie(a, b) = tuple(b, a), tie(ignore, c) = tuple(0, "c");
    return a == 2 && b == 1 && c == "c";
}
CHECK("apply, make_from_tuple") {
    return apply([](int a, int b, int c) { return a * 100 + b * 10 + c; }, tuple((int)whole(1), 2, 3)) == 123 && make_from_tuple<string>(tuple(3, 'x')) == "xxx";
}
CHECK("tuple_size, tuple_size_v, tuple_element, tuple_element_t, basic_common_reference") {
    using T = tuple<int, char>;
    static_assert(tuple_size<T>::value == 2 && tuple_size_v<T> == 2 && is_same_v<tuple_element<1, T>::type, char> && is_same_v<tuple_element_t<0, T>, int>);
    static_assert(is_same_v<basic_common_reference<tuple<int>, tuple<long>, type_identity_t, type_identity_t>::type, tuple<long>>);
    return whole(1);
}
