#include <setjmp.h>

static jmp_buf place;
static void leave(int depth) {
    if (depth) leave(depth - 1);
    longjmp(place, 5);
}
CHECK("jmp_buf, setjmp, longjmp") {
    switch (setjmp(place)) {
    case 0: leave(10);
    case 5: return 1;
    default: return 0;
    }
}
