#include <source_location>
#include <string_view>
using namespace std;

static source_location here(source_location place = source_location::current()) { return place; }
CHECK("source_location") {
    int line = __LINE__ + 1;
    source_location place = here();
    return (int)place.line() == line && place.column() > 1 && string_view(place.file_name()).ends_with("check.c") && string_view(place.function_name()).contains("check") && whole(1);
}
