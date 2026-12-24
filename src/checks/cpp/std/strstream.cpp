#include <strstream>
#include <string>
using namespace std;

CHECK("ostrstream") {
    char text[20];
    ostrstream out(text, sizeof text);
    out << "x=" << whole(5) << ends;
    return same(text, "x=5") && out.pcount() == 4;
}
CHECK("istrstream") {
    istrstream in(str("12 word"));
    int a;
    string b;
    in >> a >> b;
    return a == 12 && b == "word";
}
CHECK("strstream, strstreambuf") {
    char text[20] = "";
    strstream both(text, sizeof text, ios::in | ios::out);
    strstreambuf buffer("ab", 2);
    int a;
    both << whole(7) << ' ', both >> a;
    return a == 7 && buffer.sgetc() == 'a';
}
