#include <text_encoding>
#include <ranges>
#include <string_view>
using namespace std;

CHECK("text_encoding") {
    // standard: c++26
    text_encoding utf8("utf8"), literal = text_encoding::literal();
    int aliases = 0;
    for (const char *name : utf8.aliases()) aliases += *name != 0;
    return utf8.mib() == text_encoding::UTF8 && literal == utf8 && string_view(text_encoding(text_encoding::UTF8).name()) == "UTF-8" && aliases;
}
CHECK("ranges::enable_borrowed_range") {
    // standard: c++26
    return ranges::enable_borrowed_range<text_encoding::aliases_view>;
}
