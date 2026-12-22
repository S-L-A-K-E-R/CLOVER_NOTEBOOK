#include <wctype.h>

/* Compare a classifier with the exact list of ASCII characters it accepts. */
static int accepts(int (*test)(wint_t), const char *wanted) {
    for (int c = 0; c < 128; c++) {
        int expected = 0;
        for (const char *p = wanted; *p; p++) expected |= *p == c;
        if (!!test(c) != expected) return 0;
    }
    return !test(WEOF);
}
#define DIGITS "0123456789"
#define LOWER "abcdefghijklmnopqrstuvwxyz"
#define UPPER "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
#define MARKS "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~"

CHECK("iswalnum") { return accepts(iswalnum, DIGITS LOWER UPPER) && iswalnum(L'é'); }
CHECK("iswalpha") { return accepts(iswalpha, LOWER UPPER) && iswalpha(L'é'); }
CHECK("iswblank") { return accepts(iswblank, " \t"); }
CHECK("iswcntrl") { return iswcntrl(L'\n') && iswcntrl(127) && !iswcntrl(L' ') && !iswcntrl(L'a'); }
CHECK("iswdigit") { return accepts(iswdigit, DIGITS); }
CHECK("iswgraph") { return accepts(iswgraph, DIGITS LOWER UPPER MARKS) && iswgraph(L'é'); }
CHECK("iswlower") { return accepts(iswlower, LOWER) && iswlower(L'é'); }
CHECK("iswprint") { return accepts(iswprint, " " DIGITS LOWER UPPER MARKS) && iswprint(L'é'); }
CHECK("iswpunct") { return accepts(iswpunct, MARKS); }
CHECK("iswspace") { return accepts(iswspace, " \t\n\v\f\r"); }
CHECK("iswupper") { return accepts(iswupper, UPPER) && iswupper(L'É'); }
CHECK("iswxdigit") { return accepts(iswxdigit, DIGITS "abcdefABCDEF"); }
CHECK("wctype, wctype_t, iswctype") {
    const char *names[] = {"alnum", "alpha", "blank", "cntrl", "digit", "graph", "lower", "print", "punct", "space", "upper", "xdigit"};
    for (int i = 0; i < 12; i++)
        if (!wctype(names[i])) return 0;
    wctype_t digit = wctype("digit");
    return iswctype(L'5', digit) && !iswctype(L'a', digit) && !wctype("clover");
}
CHECK("towlower, towupper") {
    return towlower(L'Q') == L'q' && towupper(L'q') == L'Q' && towupper(L'é') == L'É' && towlower(L'É') == L'é' && towupper(L'7') == L'7';
}
CHECK("wctrans, wctrans_t, towctrans") {
    wctrans_t upper = wctrans("toupper"), lower = wctrans("tolower");
    return upper && lower && towctrans(L'q', upper) == L'Q' && towctrans(L'Q', lower) == L'q' && !wctrans("clover");
}
CHECK("wint_t, WEOF") { return (wint_t)WEOF == WEOF && !iswprint(WEOF); }
