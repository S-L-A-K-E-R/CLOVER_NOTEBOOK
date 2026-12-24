#include <stdlib.h>
#include <string.h>

/* Whether a result has a type. */
#define HAS_TYPE(type, value) _Generic((value), type: 1, default: 0)

CHECK("memccpy") {
    char buffer[8] = {};
    return memccpy(buffer, str("one,two"), ',', sizeof buffer) == buffer + 4 && same(buffer, "one,") &&
           !memccpy(buffer, str("one"), 'x', 3);
}
CHECK("memset_explicit") {
    char secret[4] = "abc";
    return memset_explicit(secret, 0, sizeof secret) == secret && !secret[0] && !secret[2];
}
CHECK("strdup, strndup") {
    char *copy = strdup(str("one,two")), *part = strndup(str("one,two"), 3);
    int right = same(copy, "one,two") && same(part, "one");
    free(copy);
    free(part);
    return right;
}
CHECK("strchr: keeps const") {
    const char *text = str("one,two");
    char own[] = "one,two";
    return HAS_TYPE(const char *, strchr(text, ',')) && HAS_TYPE(char *, strchr(own, ',')) && strchr(text, ',') == text + 3;
}
CHECK("strrchr: keeps const") {
    const char *text = str("one,two");
    char own[] = "one,two";
    return HAS_TYPE(const char *, strrchr(text, 'o')) && HAS_TYPE(char *, strrchr(own, 'o')) && strrchr(text, 'o') == text + 6;
}
CHECK("strpbrk: keeps const") {
    const char *text = str("one,two");
    char own[] = "one,two";
    return HAS_TYPE(const char *, strpbrk(text, ",;")) && HAS_TYPE(char *, strpbrk(own, ",;")) && strpbrk(text, ",;") == text + 3;
}
CHECK("strstr: keeps const") {
    const char *text = str("one,two");
    char own[] = "one,two";
    return HAS_TYPE(const char *, strstr(text, "two")) && HAS_TYPE(char *, strstr(own, "two")) && strstr(text, "two") == text + 4;
}
CHECK("memchr: keeps const") {
    const char *text = str("one,two");
    char own[] = "one,two";
    return HAS_TYPE(const void *, memchr(text, 'n', 7)) && HAS_TYPE(void *, memchr(own, 'n', 7)) && memchr(text, 'n', 7) == text + 1;
}
CHECK("__STDC_VERSION_STRING_H__") { return __STDC_VERSION_STRING_H__ >= 202311L; }
