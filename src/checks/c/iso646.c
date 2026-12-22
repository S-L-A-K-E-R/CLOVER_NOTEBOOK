#include <iso646.h>

CHECK("and, or, not") { return (whole(1) and whole(2)) and (whole(0) or whole(3)) and not whole(0); }
CHECK("bitand, bitor, xor, compl") {
    return (whole(6) bitand 3) == 2 && (whole(6) bitor 3) == 7 && (whole(6) xor 3) == 5 && compl whole(0) == -1;
}
CHECK("and_eq, or_eq, xor_eq, not_eq") {
    int value = whole(6);
    value and_eq 3;
    value or_eq 8;
    value xor_eq 1;
    return value == 11 && value not_eq 10;
}
