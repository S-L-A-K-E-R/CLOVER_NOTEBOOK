#include <sstream>
#include <string>
using namespace std;

CHECK("stringstream, basic_stringstream") {
    stringstream both;
    both << whole(12) << ' ' << 3.5 << " text";
    int a;
    double b;
    string c;
    both >> a >> b >> c;
    static_assert(is_same_v<stringstream, basic_stringstream<char>>);
    return a == 12 && b == 3.5 && c == "text" && both.eof();
}
CHECK("istringstream, basic_istringstream") {
    istringstream in(str("1 2 3"));
    int sum = 0;
    for (int x; in >> x;) sum += x;
    basic_istringstream<char> other("9");
    in.clear(), in.str("4"), in >> sum;
    return sum == 4 && other.get() == '9';
}
CHECK("ostringstream, basic_ostringstream") {
    ostringstream out;
    basic_ostringstream<char> more("ab", ios::ate);
    out << "x=" << whole(5), more << 'c';
    return out.str() == "x=5" && out.view() == "x=5" && more.str() == "abc";
}
CHECK("stringbuf, basic_stringbuf") {
    stringbuf text(str("abc"));
    basic_stringbuf<char> other;
    other.sputn("xy", 2);
    return text.sbumpc() == 'a' && text.in_avail() == 2 && other.str() == "xy";
}
CHECK("wstringstream, wistringstream, wostringstream, wstringbuf") {
    wstringstream a;
    wistringstream b(L"7");
    wostringstream c;
    wstringbuf d(L"\u00e9");
    int x, y;
    a << 5, a >> x, b >> y, c << x + y << L'\u00e9';
    return c.str() == L"12\u00e9" && d.sgetc() == 0xe9;
}
