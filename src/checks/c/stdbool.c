#include <stdbool.h>

CHECK("bool, true, false, __bool_true_false_are_defined") {
    bool value = whole(42);
    return value == true && !false && sizeof(bool) == 1 && __bool_true_false_are_defined == 1;
}
