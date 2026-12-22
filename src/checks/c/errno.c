#include <errno.h>
#include <stdlib.h>

CHECK("errno") {
    errno = 0;
    strtol(str("999999999999999999999"), 0, 10);
    return errno == ERANGE;
}
CHECK("EDOM, ERANGE, EILSEQ") {
    return EDOM > 0 && ERANGE > 0 && EILSEQ > 0 && EDOM != ERANGE && ERANGE != EILSEQ && EDOM != EILSEQ;
}
