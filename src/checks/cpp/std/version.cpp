#include <version>

CHECK("version") {
    return __cpp_lib_ranges >= 201911 && __cpp_lib_format >= 201907 && __cpp_lib_print >= 202207 && whole(1);
}
