/* Runs the checks from the one given as the first argument. Progress goes
   straight to the output descriptor, so stdio itself can be tested. */
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

extern int (*const clover_checks[])(void);
extern const int clover_check_count;

static void mark(char event, int value) {
    char text[16] = {1, event}, digits[12];
    int length = 2, count = 0;
    do digits[count++] = '0' + value % 10;
    while (value /= 10);
    while (count) text[length++] = digits[--count];
    text[length++] = 2;
    write(1, text, length);
}

int main(int argc, char **argv) {
    for (int i = argc > 1 ? atoi(argv[1]) : 0; i < clover_check_count; i++) {
        mark('B', i);
        mark('E', clover_checks[i]() != 0);
    }
    return 0;
}
