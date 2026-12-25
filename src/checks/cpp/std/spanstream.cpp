#include <spanstream>
#include <string>
#include <string_view>
using namespace std;

CHECK("spanstream, ispanstream, ospanstream") {
    char text[10] = {};
    ospanstream out(text);
    out << whole(42) << ' ' << 7;
    int x, y;
    ispanstream(out.span()) >> x >> y;
    spanstream both(text);
    both << "ab ";
    string word;
    both >> word;
    return x == 42 && y == 7 && out.span().size() == 4 && word == "ab" && both.span().data() == text;
}
CHECK("spanstream: a full one") {
    char text[3];
    ospanstream out(text);
    out << "abc";
    bool fits = out.good();
    out << 'd';
    return fits && out.bad() && string_view(text, 3) == "abc" && whole(1);
}
CHECK("spanbuf, wspanbuf") {
    char text[8] = {};
    spanbuf a(text);
    ostream(&a) << "clover";
    a.pubseekpos(1, ios::out);
    a.sputc('L');
    wchar_t wide[4] = {};
    wspanbuf b(wide);
    wostream(&b) << L"xy";
    return same(text, "cLover") && b.span().size() == 2 && wide[1] == L'y' && whole(1);
}
CHECK("wspanstream, wispanstream, wospanstream") {
    wchar_t text[6] = {};
    wospanstream(text) << whole(123);
    int x, y;
    wispanstream(text) >> x;
    wspanstream both(text);
    both << 45 << L' ', both >> y;
    return x == 123 && y == 45;
}
CHECK("basic_spanbuf, basic_spanstream, basic_ispanstream, basic_ospanstream") {
    return is_same_v<basic_spanbuf<char>, spanbuf> && is_same_v<basic_spanstream<char>, spanstream> && is_same_v<basic_ispanstream<char>, ispanstream> &&
           is_same_v<basic_ospanstream<char>, ospanstream> && whole(1);
}
