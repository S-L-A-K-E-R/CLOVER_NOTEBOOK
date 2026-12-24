#include <codecvt>
#include <locale>
#include <string>
using namespace std;

CHECK("codecvt_utf8, codecvt_mode") {
    wstring_convert<codecvt_utf8<char32_t>, char32_t> convert;
    wstring_convert<codecvt_utf8<wchar_t, 0x10ffff, codecvt_mode::generate_header>> marked;
    return convert.from_bytes(str("\xf0\x9f\x8d\x80")) == U"\U0001F340" && convert.to_bytes(U"\u00e9") == "\xc3\xa9" && marked.to_bytes(L"a") == "\xef\xbb\xbf""a";
}
CHECK("codecvt_utf8_utf16") {
    wstring_convert<codecvt_utf8_utf16<char16_t>, char16_t> convert;
    return convert.from_bytes(str("\xf0\x9f\x8d\x80")) == u"\U0001F340" && convert.to_bytes(u"\U0001F340") == "\xf0\x9f\x8d\x80";
}
CHECK("codecvt_utf16") {
    wstring_convert<codecvt_utf16<wchar_t, 0x10ffff, little_endian>> convert;
    return convert.to_bytes(L"A") == string("A\0", 2) && convert.from_bytes(string("\xe9\0", 2)) == L"\u00e9";
}
