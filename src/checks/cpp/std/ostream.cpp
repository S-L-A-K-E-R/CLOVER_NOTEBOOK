#include <ostream>
#include <print>
#include <sstream>
using namespace std;

struct Point { int x, y; };
static ostream &operator<<(ostream &out, Point p) { return out << '(' << p.x << ", " << p.y << ')'; }

CHECK("ostream, basic_ostream") {
    stringbuf text;
    ostream out(&text);
    basic_ostream<char> &same_type = out;
    same_type << Point{1, (int)whole(-2)} << ' ' << 2.5f << 'c' << nullptr;
    out.put('!').write("abcdef", 3);
    return text.str().starts_with("(1, -2) 2.5c") && text.str().ends_with("!abc") && out.tellp() == (int)text.str().size();
}
CHECK("endl, ends, flush") {
    ostringstream out;
    out << 'a' << endl << 'b' << ends << flush;
    return out.str() == string("a\nb\0", 4);
}
CHECK("wostream") {
    wstringbuf text;
    wostream out(&text);
    out << L"\u00e9" << whole(1);
    return text.str() == L"\u00e91";
}
CHECK("print, println, vprint_unicode, vprint_nonunicode") {
    ostringstream out;
    int x = whole(3);
    print(out, "{}", x), println(out, "{:02}", 1);
    vprint_unicode(out, "{}", make_format_args(x)), vprint_nonunicode(out, "{}", make_format_args(x));
    return out.str() == "301\n33";
}
