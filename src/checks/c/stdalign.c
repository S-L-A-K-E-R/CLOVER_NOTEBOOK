#include <stdalign.h>

CHECK("alignas") {
    alignas(64) char buffer[3];
    return (unsigned long)buffer % 64 == 0;
}
CHECK("alignof") { return alignof(double) == 8 && alignof(char) == 1; }
CHECK("__alignas_is_defined, __alignof_is_defined") {
    // removed: c23
    return __alignas_is_defined == 1 && __alignof_is_defined == 1;
}
