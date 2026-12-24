#include "greet.h"
#include "marks.h"

#include <stdio.h>

int greet_write(char *out, size_t size, const char *name, greet_style style) {
    char marks[9];
    greet_marks(marks, style.excitement);
    return snprintf(out, size, "%s, %.*s%s", style.word, GREET_MAX_NAME, name,
                    marks);
}

void greet(const char *name) {
    char text[GREET_MAX_NAME + 32];
    greet_write(text, sizeof text, name, (greet_style){"Hello", 1});
    puts(text);
}
