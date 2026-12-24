#include <charconv>
#include <string_view>
#include <system_error>
using namespace std;

CHECK("to_chars, to_chars_result") {
    char text[64];
    auto show = [&](auto... value) {
        to_chars_result result = to_chars(text, text + sizeof text, value...);
        return string_view(text, result.ptr);
    };
    return show(whole(-42)) == "-42" && show(255, 16) == "ff" && show(num(0.1)) == "0.1" && show(1.5f) == "1.5" &&
           show(1e300) == "1e+300" && show(3.14159, chars_format::fixed, 2) == "3.14";
}
CHECK("to_chars: too little room") {
    char text[2];
    return to_chars(text, text + 2, whole(12345)).ec == errc::value_too_large;
}
CHECK("from_chars, from_chars_result") {
    string_view text = str("123abc");
    int value = 0, hex = 0;
    from_chars_result result = from_chars(text.data(), text.data() + 6, value);
    from_chars(text.data(), text.data() + 6, hex, 16);
    signed char small = 1;
    auto large = from_chars(text.data(), text.data() + 3, small);
    return value == 123 && *result.ptr == 'a' && hex == 0x123abc && small == 123 && large.ec == errc() &&
           from_chars(text.data() + 3, text.data() + 6, value).ec == errc::invalid_argument;
}
CHECK("from_chars: floating point, chars_format") {
    string_view text = str("-2.5e3x");
    double value = 0;
    float part = 0;
    auto result = from_chars(text.data(), text.data() + text.size(), value);
    from_chars(text.data(), text.data() + text.size(), part, chars_format::fixed);
    return value == -2500 && *result.ptr == 'x' && part == -2.5f;
}
