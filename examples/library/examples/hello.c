#include "greet.h"
#include <stdio.h>

int main(void) {
    greet("Clover");

    char text[64];
    int length = greet_write(text, sizeof text, "library", (greet_style){"Welcome", 3});
    printf("%s (%d characters)\n", text, length);
    return 0;
}
