#include <errno.h>
#include <string.h>

CHECK("memchr") {
    const char *text = str("clover");
    return memchr(text, 'v', 6) == text + 3 && !memchr(text, 'v', 3);
}
CHECK("memcmp") { return !memcmp(str("abc"), "abd", 2) && memcmp(str("abc"), "abd", 3) < 0 && memcmp(str("\xff"), "a", 1) > 0; }
CHECK("memcpy") {
    char copy[8] = "-------";
    return memcpy(copy, str("abc"), 3) == copy && same(copy, "abc----");
}
CHECK("memmove") {
    char text[] = "abcdef", other[] = "abcdef";
    return memmove(text + 2, text, 4) == text + 2 && same(text, "ababcd") && memmove(other, other + 2, 4) == other &&
           same(other, "cdefef");
}
CHECK("memset") {
    char text[] = "abcd";
    return memset(text + 1, 'x', 2) == text + 1 && same(text, "axxd");
}
CHECK("strcat, strncat") {
    char text[16] = "ab";
    return strcat(text, str("cd")) == text && same(text, "abcd") && strncat(text, str("efgh"), 2) == text && same(text, "abcdef");
}
CHECK("strchr, strrchr") {
    const char *text = str("banana");
    return strchr(text, 'a') == text + 1 && strrchr(text, 'a') == text + 5 && !strchr(text, 'x') && !strrchr(text, 'x') &&
           strchr(text, 0) == text + 6;
}
CHECK("strcmp, strncmp") {
    return !strcmp(str("abc"), "abc") && strcmp(str("abc"), "abd") < 0 && strcmp(str("b"), "abc") > 0 &&
           !strncmp(str("abc"), "abd", 2) && strncmp(str("abc"), "abd", 3) < 0;
}
CHECK("strcoll") { return !strcoll(str("abc"), "abc") && strcoll(str("abc"), "abd") < 0; }
CHECK("strcpy, strncpy") {
    char text[8] = "-------", part[6] = "-----";
    return strcpy(text, str("abc")) == text && same(text, "abc") && strncpy(part, str("ab"), 4) == part && !part[2] && !part[3] &&
           part[4] == '-';
}
CHECK("strspn, strcspn") { return strspn(str("112a3"), "123") == 3 && strcspn(str("abc,d"), ",;") == 3; }
CHECK("strerror") { return strlen(strerror(ENOENT)) > 0 && strcmp(strerror(ENOENT), strerror(ERANGE)); }
CHECK("strlen") { return strlen(str("clover")) == 6 && strlen(str("")) == 0; }
CHECK("strpbrk") {
    const char *text = str("key=value");
    return strpbrk(text, "=:") == text + 3 && !strpbrk(text, "?");
}
CHECK("strstr") {
    const char *text = str("green clover");
    return strstr(text, "clo") == text + 6 && !strstr(text, "red") && strstr(text, "") == text;
}
CHECK("strtok") {
    char text[] = ",a,,bc;d";
    return same(strtok(text, ",;"), "a") && same(strtok(0, ",;"), "bc") && same(strtok(0, ",;"), "d") && !strtok(0, ",;");
}
CHECK("strxfrm") {
    char text[8];
    return strxfrm(text, str("abc"), sizeof text) == 3 && same(text, "abc");
}
CHECK("size_t, NULL") { return (size_t)-1 > 0 && strchr(str("a"), 'b') == NULL; }
