#include <optional>
#include <string>
using namespace std;

CHECK("optional, make_optional") {
    optional<string> a, b = str("text"), c = make_optional<string>(3, 'x');
    a = "new", b->append("!"), c.reset();
    a.emplace(2, 'e');
    return *a == "ee" && b.value() == "text!" && !c && c.value_or("none") == "none" && b.has_value() && a < b;
}
CHECK("optional: and_then, transform, or_else") {
    optional<int> a = (int)whole(4), none;
    auto half = [](int x) { return x % 2 ? optional<int>() : x / 2; };
    return a.and_then(half).and_then(half) == 1 && a.and_then(half).transform([](int x) { return x * 1.5; }) == 3.0 && none.or_else([] { return optional(7); }) == 7;
}
CHECK("nullopt, nullopt_t") {
    optional<int> a = (int)whole(1);
    a = nullopt;
    static_assert(is_same_v<decltype(nullopt), const nullopt_t>);
    return a == nullopt;
}
CHECK("bad_optional_access") {
    optional<int> a;
    try { return a.value(); } catch (const bad_optional_access &) { return whole(1); }
}
