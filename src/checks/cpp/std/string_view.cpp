#include <string_view>
#include <string>
using namespace std;

CHECK("string_view, basic_string_view") {
    string_view a = str("  clover  ");
    a.remove_prefix(2), a.remove_suffix(2);
    basic_string_view<char> b = a.substr(1, 3);
    return a == "clover" && a.size() == 6 && b == "lov" && a.find('v') == 3 && a.starts_with("clo") && a.ends_with("er") &&
           a.contains("love") && a.front() == 'c' && string(b) + "e" == "love" && "abc"sv.length() == 3;
}
CHECK("wstring_view, u8string_view, u16string_view, u32string_view") {
    wstring_view a = L"ab";
    u8string_view b = u8"\u00e9";
    u16string_view c = u"abc";
    u32string_view d = U"\U0001F340";
    return a.size() == 2 && b.size() == 2 && c.back() == u'c' && d.size() == 1;
}
CHECK("ranges::enable_view, ranges::enable_borrowed_range") {
    return ranges::enable_view<string_view> && ranges::enable_borrowed_range<string_view>;
}
