#include <stdnoreturn.h>
#include <stdlib.h>

static noreturn void leave(void) { exit(4); }
CHECK("noreturn") {
    // exits: 4
    leave();
}
