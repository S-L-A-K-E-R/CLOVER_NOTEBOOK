#include "marks.h"

void greet_marks(char out[9], int count) {
    int i = 0;
    for (; i < count && i < 8; i++) out[i] = '!';
    out[i] = '\0';
}
