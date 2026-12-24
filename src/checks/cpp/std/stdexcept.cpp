#include <stdexcept>
#include <string>
#include <typeinfo>
using namespace std;

template <class Error, class Base> static bool caught() {
    try { if (whole(1)) throw Error("text"); } catch (const Base &e) { return same(e.what(), "text") && typeid(e) == typeid(Error); }
    return false;
}
CHECK("logic_error, invalid_argument, domain_error, length_error, out_of_range") {
    return caught<logic_error, exception>() && caught<invalid_argument, logic_error>() && caught<domain_error, logic_error>() && caught<length_error, logic_error>() && caught<out_of_range, logic_error>();
}
CHECK("runtime_error, range_error, overflow_error, underflow_error") {
    return caught<runtime_error, exception>() && caught<range_error, runtime_error>() && caught<overflow_error, runtime_error>() && caught<underflow_error, runtime_error>();
}
