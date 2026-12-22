#include <locale.h>
#include <stddef.h>

CHECK("setlocale") {
    return setlocale(LC_ALL, 0) && same(setlocale(LC_ALL, "C"), "C");
}
CHECK("LC_ALL, LC_COLLATE, LC_CTYPE, LC_MONETARY, LC_NUMERIC, LC_TIME") {
    int categories[] = {LC_ALL, LC_COLLATE, LC_CTYPE, LC_MONETARY, LC_NUMERIC, LC_TIME};
    for (int i = 0; i < 6; i++)
        if (!setlocale(categories[i], "C")) return 0;
    return 1;
}
CHECK("localeconv, struct lconv") {
    struct lconv *format = localeconv();
    return same(format->decimal_point, ".") && same(format->thousands_sep, "");
}
CHECK("NULL") { return setlocale(LC_ALL, NULL) != NULL; }
