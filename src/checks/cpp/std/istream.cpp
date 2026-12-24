#include <istream>
#include <sstream>
#include <string>
using namespace std;

CHECK("istream, basic_istream") {
    stringbuf text(str("12 0x1f 3.5 yz"));
    istream in(&text);
    int a, b;
    double c;
    char d, e;
    in >> a >> hex >> b >> c >> d;
    in.get(e);
    static_assert(is_same_v<istream, basic_istream<char>>);
    return a == 12 && b == 31 && c == 3.5 && d == 'y' && e == 'z' && in.good() && in.get() == EOF && in.eof();
}
CHECK("istream: read, gcount, ignore, peek, unget, putback, seekg, tellg, getline") {
    istringstream in(str("abcdef\nrest"));
    char part[4] = {}, line[10];
    in.read(part, 3);
    bool read = in.gcount() == 3 && same(part, "abc") && in.peek() == 'd';
    in.get(), in.unget(), in.ignore(2);
    bool at = in.tellg() == 5;
    in.seekg(1), in.getline(line, 10);
    return read && at && same(line, "bcdef") && in.get() == 'r' && in.putback('r').get() == 'r' && in.seekg(0, ios::end).tellg() == 11;
}
CHECK("istream: exceptions") {
    istringstream in(str("x"));
    int a;
    in.exceptions(ios::failbit);
    try { in >> a; } catch (const ios::failure &) { return in.fail(); }
    return 0;
}
CHECK("iostream, basic_iostream, wistream, wiostream") {
    stringbuf text;
    wstringbuf wide(L"7");
    iostream both(&text);
    basic_iostream<char> &same_type = both;
    wiostream other(&wide);
    wistream &in = other;
    int a, b;
    same_type << whole(5) << ' ';
    both >> a, in >> b;
    return a == 5 && b == 7;
}
CHECK("ws") {
    istringstream in(str(" \n\t x"));
    in >> ws;
    return in.peek() == 'x';
}
