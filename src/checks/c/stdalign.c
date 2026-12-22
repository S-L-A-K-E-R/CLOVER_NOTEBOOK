#include <stdalign.h>

CHECK("alignas, __alignas_is_defined") {
    alignas(64) char buffer[3];
    return (unsigned long)buffer % 64 == 0 && __alignas_is_defined == 1;
}
CHECK("alignof, __alignof_is_defined") { return alignof(double) == 8 && alignof(char) == 1 && __alignof_is_defined == 1; }
