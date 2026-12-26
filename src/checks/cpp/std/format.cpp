#include <format>
#include <iterator>
#include <string>
#include <vector>
using namespace std;

struct Point { int x, y; };
template <> struct std::formatter<Point> : formatter<int> {
    template <class Context> auto format(Point p, Context &context) const {
        auto out = format_to(context.out(), "(");
        context.advance_to(out);
        out = formatter<int>::format(p.x, context);
        out = format_to(out, "; ");
        context.advance_to(out);
        return format_to(formatter<int>::format(p.y, context), ")");
    }
};
struct Word { string_view text; };
template <> struct std::formatter<Word> {
    bool upper = false;
    constexpr auto parse(basic_format_parse_context<char> &context) {
        auto at = context.begin();
        if (at != context.end() && *at == 'u') upper = true, ++at;
        return at;
    }
    auto format(Word word, format_context &context) const {
        auto out = context.out();
        for (char c : word.text) *out++ = upper ? c - 32 : c;
        return out;
    }
};
struct Wide { int x; };
template <> struct std::formatter<Wide, wchar_t> {
    constexpr auto parse(wformat_parse_context &context) { return context.begin(); }
    auto format(Wide w, wformat_context &context) const { return format_to(context.out(), L"<{}>", w.x); }
};

CHECK("format") {
    return format("{} {} {} {}", whole(42), "text", 'c', true) == "42 text c true" && format("{1}{0}{1}", 1, 2) == "212" && format("{{}}") == "{}";
}
CHECK("format: width, alignment, fill and sign") {
    return format("[{:5}][{:<5}][{:^5}][{:*>5}]", 42, 42, 42, 42) == "[   42][42   ][ 42  ][***42]" && format("{:+} {:05} {:{}}", 3, -7, 1, 4) == "+3 -0007    1";
}
CHECK("format: bases and floating point") {
    return format("{:x} {:#X} {:b} {:#o} {:c}", 255, 255, 5, 8, 65) == "ff 0XFF 101 010 A" &&
           format("{} {:.2f} {:e} {:g} {:a}", num(0.1), num(3.14159), 1500.0, 1e10, 1.0) == "0.1 3.14 1.500000e+03 1e+10 1p+0";
}
CHECK("format: text, escapes and Unicode width") {
    return format("{:.3}|{:>4}|{:?}", "clover", "ab", "a\n\"") == "clo|  ab|\"a\\n\\\"\"" && format("{:*^4}", "\U0001F340") == "*\U0001F340*";
}
CHECK("format: containers, pairs and pointers") {
    return format("{} {} {}", vector{1, 2}, pair{1, 'a'}, vector{"x"}) == "[1, 2] (1, 'a') [\"x\"]" && format("{::02}", vector{1, 2}) == "[01, 02]" &&
           format("{}", (void *)16) == "0x10";
}
CHECK("formatter, format_context, basic_format_context, format_parse_context, basic_format_parse_context") {
    static_assert(is_same_v<format_parse_context, basic_format_parse_context<char>> && is_same_v<format_context::char_type, char>);
    static_assert(is_same_v<format_context, basic_format_context<format_context::iterator, char>>);
    return format("{:03} {:u}", Point{1, (int)whole(2)}, Word{"abc"}) == "(001; 002) ABC";
}
CHECK("wformat_context, wformat_parse_context, make_wformat_args, wformat_args, wformat_string") {
    int x = whole(5);
    auto store = make_wformat_args(x);
    wformat_args args = store;
    wformat_string<int> pattern = L"{}";
    return format(L"{} {}", Wide{3}, L"z") == L"<3> z" && vformat(L"{:3}", args) == L"  5" && pattern.get() == L"{}";
}
CHECK("format_to, format_to_n, format_to_n_result, formatted_size") {
    string text;
    char buffer[8] = {};
    format_to(back_inserter(text), "{}-{}", 1, whole(2));
    format_to_n_result<char *> result = format_to_n(buffer, 4, "{}", 1234567);
    return text == "1-2" && result.size == 7 && result.out == buffer + 4 && same(buffer, "1234") && formatted_size("{:10}", 1) == 10;
}
CHECK("vformat, vformat_to, make_format_args, format_args, basic_format_args, format_error") {
    int x = whole(7);
    string text;
    auto store = make_format_args(x);
    format_args args = store;
    static_assert(is_same_v<format_args, basic_format_args<format_context>>);
    vformat_to(back_inserter(text), "{}", args);
    try { text += vformat("{:d", args); } catch (const format_error &) { return text == "7" && vformat("{:02}", args) == "07"; }
    return 0;
}
CHECK("basic_format_arg, visit_format_arg") {
    int x = whole(7);
    auto store = make_format_args(x);
    basic_format_arg<format_context> arg = format_args(store).get(0);
    auto read = []<class T>(T value) { if constexpr (is_same_v<T, int>) return value; else return 0; };
    return visit_format_arg(read, arg) == 7;
}
CHECK("basic_format_string, format_string") {
    auto wrap = []<class... T>(format_string<T...> pattern, T &&...values) { return format(pattern, forward<T>(values)...); };
    basic_format_string<char, int> pattern = "<{}>";
    return wrap("{}{}", 1, 'b') == "1b" && pattern.get() == "<{}>";
}
CHECK("formattable, format_kind, range_format, range_formatter, enable_nonlocking_formatter_optimization") {
    struct Nothing {};
    range_formatter<int> list;
    list.set_brackets("{", "}"), list.set_separator("|");
    static_assert(formattable<int, char> && !formattable<Nothing, char> && format_kind<vector<int>> == range_format::sequence);
    static_assert(enable_nonlocking_formatter_optimization<int>);
    return format("{}", vector{whole(1)}) == "[1]";
}
CHECK("dynamic_format") {
    // standard: c++26
    return format(dynamic_format(str("{:>3}")), 5) == "  5";
}
