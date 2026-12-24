#include <ios>
#include <sstream>
#include <system_error>
using namespace std;

#define SHOWN(...) (([&] { ostringstream out; out << __VA_ARGS__; return out.str(); })())

CHECK("boolalpha, noboolalpha, showpos, noshowpos, showbase, noshowbase, uppercase, nouppercase, showpoint, noshowpoint") {
    return SHOWN(boolalpha << true << noboolalpha << true) == "true1" && SHOWN(showpos << 1 << noshowpos << 1) == "+11" &&
           SHOWN(hex << showbase << 255 << noshowbase << uppercase << 255 << nouppercase << 255) == "0xffFFff" &&
           SHOWN(showpoint << num(2) << noshowpoint << num(2)) == "2.000002";
}
CHECK("dec, hex, oct, left, right, internal") {
    ostringstream out;
    out.fill('.');
    auto put = [&](auto &how, int value) { out.width(4), out << how << value; };
    put(left, 5), put(right, 5), put(internal, -5);
    return out.str() == "5......5-..5" && SHOWN(oct << 8 << hex << 10 << dec << 10) == "10a10";
}
CHECK("fixed, scientific, hexfloat, defaultfloat") {
    return SHOWN(fixed << num(1.5) << ' ' << scientific << 1.5 << ' ' << defaultfloat << 1.5) == "1.500000 1.500000e+00 1.5" && SHOWN(hexfloat << num(1)) == "0x1p+0";
}
CHECK("skipws, noskipws, unitbuf, nounitbuf") {
    istringstream in(str("a b"));
    ostringstream out;
    char a, b, c;
    in >> noskipws >> a >> b >> skipws >> c;
    out << unitbuf;
    bool each = out.flags() & ios_base::unitbuf;
    out << nounitbuf;
    return b == ' ' && c == 'b' && each && !(out.flags() & ios_base::unitbuf);
}
CHECK("ios, basic_ios, ios_base, wios") {
    ostringstream out;
    ios &base = out;
    basic_ios<char> &same_type = base;
    base.setstate(ios_base::eofbit);
    bool ended = same_type.eof() && !same_type.fail();
    base.clear(), base.precision(3), base.fill('*');
    int slot = ios_base::xalloc();
    base.iword(slot) = whole(8);
    static_assert(is_same_v<wios, basic_ios<wchar_t>>);
    return ended && base.good() && base.precision() == 3 && base.fill() == '*' && base.iword(slot) == 8;
}
CHECK("fpos, streamoff, streamsize") {
    fpos<mbstate_t> place = streamoff(whole(5));
    streamsize size = 3;
    return place + streamoff(size) == streampos(8) && place - streampos(1) == 4;
}
CHECK("io_errc, iostream_category, make_error_code, make_error_condition, is_error_code_enum") {
    error_code code = make_error_code(io_errc::stream);
    return code.category() == iostream_category() && code == make_error_condition(io_errc::stream) && is_error_code_enum<io_errc>::value && !code.message().empty();
}
