#include <ctype.h>

/* Compare a classifier with the exact list of ASCII characters it accepts. */
static int accepts(int (*test)(int), const char *wanted) {
    for (int c = 0; c < 128; c++) {
        int expected = 0;
        for (const char *p = wanted; *p; p++) expected |= *p == c;
        if (!!test(c) != expected) return 0;
    }
    return !test(-1);
}
static int control(int c) { return c < 32 || c == 127; }
#define DIGITS "0123456789"
#define LOWER "abcdefghijklmnopqrstuvwxyz"
#define UPPER "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
#define MARKS "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~"

CHECK("isalnum") { return accepts(isalnum, DIGITS LOWER UPPER); }
CHECK("isalpha") { return accepts(isalpha, LOWER UPPER); }
CHECK("isblank") { return accepts(isblank, " \t"); }
CHECK("iscntrl") {
    for (int c = 0; c < 128; c++)
        if (!!iscntrl(c) != control(c)) return 0;
    return 1;
}
CHECK("isdigit") { return accepts(isdigit, DIGITS); }
CHECK("isgraph") { return accepts(isgraph, DIGITS LOWER UPPER MARKS); }
CHECK("islower") { return accepts(islower, LOWER); }
CHECK("isprint") { return accepts(isprint, " " DIGITS LOWER UPPER MARKS); }
CHECK("ispunct") { return accepts(ispunct, MARKS); }
CHECK("isspace") { return accepts(isspace, " \t\n\v\f\r"); }
CHECK("isupper") { return accepts(isupper, UPPER); }
CHECK("isxdigit") { return accepts(isxdigit, DIGITS "abcdefABCDEF"); }
CHECK("tolower") {
    return tolower(whole('Q')) == 'q' && tolower(whole('q')) == 'q' && tolower(whole('7')) == '7';
}
CHECK("toupper") {
    return toupper(whole('q')) == 'Q' && toupper(whole('Q')) == 'Q' && toupper(whole('7')) == '7';
}
