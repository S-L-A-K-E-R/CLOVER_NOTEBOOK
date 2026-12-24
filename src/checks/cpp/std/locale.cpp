#include <locale>
#include <codecvt>
#include <iterator>
#include <sstream>
#include <string>
using namespace std;

struct Dots : numpunct<char> {
    char do_thousands_sep() const override { return '.'; }
    char do_decimal_point() const override { return ','; }
    string do_grouping() const override { return "\3"; }
    string do_truename() const override { return "ja"; }
};

/* The versions with a name are made to be owned by a locale. */
template <class Facet> struct Own : Facet { using Facet::Facet; };

CHECK("locale, has_facet, use_facet") {
    locale plain = locale::classic(), dotted(plain, new Dots);
    ostringstream out;
    out.imbue(dotted);
    out << whole(1234567) << ' ' << num(2.5) << ' ' << boolalpha << true;
    return out.str() == "1.234.567 2,5 ja" && plain.name() == "C" && has_facet<ctype<char>>(plain) && use_facet<numpunct<char>>(dotted).decimal_point() == ',';
}
CHECK("isalpha, isdigit, isalnum, isspace, isblank, ispunct, isprint, isgraph, iscntrl, isxdigit, isupper, islower") {
    locale l;
    char a = whole('a');
    return isalpha(a, l) && isdigit('1', l) && isalnum('1', l) && isspace('\n', l) && isblank(' ', l) && ispunct('!', l) && isprint(' ', l) &&
           !isgraph(' ', l) && iscntrl('\n', l) && isxdigit('f', l) && isupper('A', l) && islower(a, l) && !isdigit(a, l);
}
CHECK("toupper, tolower") {
    return toupper((char)whole('a'), locale()) == 'A' && tolower(L'B', locale()) == L'b';
}
CHECK("ctype, ctype_base, ctype_byname") {
    auto &letters = use_facet<ctype<char>>(locale());
    char text[] = "ab1";
    letters.toupper(text, text + 3);
    locale named(locale(), new ctype_byname<char>("C"));
    return same(text, "AB1") && letters.is(ctype_base::digit, '1') && letters.widen('x') == 'x' && use_facet<ctype<char>>(named).is(ctype_base::alpha, 'q');
}
CHECK("num_put, num_get, numpunct, numpunct_byname") {
    ostringstream out;
    use_facet<num_put<char>>(locale()).put(ostreambuf_iterator<char>(out), out, ' ', (long)whole(42));
    istringstream in(str("17"));
    long value = 0;
    ios_base::iostate state = ios_base::goodbit;
    use_facet<num_get<char>>(locale()).get(istreambuf_iterator<char>(in), {}, in, state, value);
    return out.str() == "42" && value == 17 && Own<numpunct_byname<char>>("C").decimal_point() == '.';
}
CHECK("collate, collate_byname") {
    auto &order = use_facet<collate<char>>(locale());
    string a = "a", b = "b";
    return order.compare(a.data(), a.data() + 1, b.data(), b.data() + 1) < 0 && order.hash(a.data(), a.data() + 1) != order.hash(b.data(), b.data() + 1) &&
           locale()(a, b) && Own<collate_byname<char>>("C").transform(a.data(), a.data() + 1) == "a";
}
CHECK("time_get, time_put, time_base, time_get_byname, time_put_byname") {
    istringstream in(str("2026-12-24"));
    tm date = {};
    ios_base::iostate state = ios_base::goodbit;
    string pattern = "%Y-%m-%d";
    use_facet<time_get<char>>(locale()).get(istreambuf_iterator<char>(in), {}, in, state, &date, pattern.data(), pattern.data() + pattern.size());
    ostringstream out;
    use_facet<time_put<char>>(locale()).put(ostreambuf_iterator<char>(out), out, ' ', &date, 'm');
    return date.tm_year == 126 && date.tm_mday == 24 && out.str() == "12" && Own<time_get_byname<char>>("C").date_order() != time_base::ydm &&
           has_facet<time_put<char>>(locale(locale(), new time_put_byname<char>("C")));
}
CHECK("money_get, money_put, moneypunct, moneypunct_byname, money_base") {
    ostringstream out;
    use_facet<money_put<char>>(locale()).put(ostreambuf_iterator<char>(out), false, out, ' ', "123");
    istringstream in(str("456"));
    long double value = 0;
    ios_base::iostate state = ios_base::goodbit;
    use_facet<money_get<char>>(locale()).get(istreambuf_iterator<char>(in), {}, false, in, state, value);
    money_base::pattern pattern = use_facet<moneypunct<char>>(locale()).pos_format();
    return out.str() == "123" && value == 456 && pattern.field[0] >= money_base::none && Own<moneypunct_byname<char>>("C").frac_digits() >= 0;
}
CHECK("messages, messages_base, messages_byname") {
    auto &texts = use_facet<messages<char>>(locale());
    messages_base::catalog none = texts.open("nothing", locale());
    return texts.get(none, 0, 0, "default") == "default" && Own<messages_byname<char>>("C").get(none, 0, 0, "x") == "x";
}
CHECK("codecvt, codecvt_base, codecvt_byname") {
    auto &unchanged = use_facet<codecvt<char, char, mbstate_t>>(locale());
    mbstate_t state = {};
    const char *from = "ab", *next;
    char out[2], *end;
    return unchanged.always_noconv() && unchanged.in(state, from, from + 2, next, out, out + 2, end) == codecvt_base::noconv &&
           Own<codecvt_byname<char, char, mbstate_t>>("C").encoding() == 1;
}
CHECK("wstring_convert, wbuffer_convert") {
    wstring_convert<codecvt_utf8<wchar_t>> convert;
    stringbuf bytes;
    wbuffer_convert<codecvt_utf8<wchar_t>> wide(&bytes);
    wostream out(&wide);
    out << L"\u00e9" << flush;
    return convert.from_bytes("\xc3\xa9") == L"\u00e9" && convert.to_bytes(L"\u00e9") == "\xc3\xa9" && bytes.str() == "\xc3\xa9";
}
