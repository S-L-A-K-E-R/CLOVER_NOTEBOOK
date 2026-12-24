#include <system_error>
#include <string>
using namespace std;

enum class Mine { missing = 1 };
struct Category : error_category {
    const char *name() const noexcept override { return "mine"; }
    string message(int code) const override { return code == 1 ? "missing" : "?"; }
};
static const Category category;
template <> struct std::is_error_code_enum<Mine> : true_type {};
static error_code make_error_code(Mine code) { return {(int)code, category}; }

CHECK("error_code, error_category, is_error_code_enum, is_error_code_enum_v") {
    error_code a = Mine::missing, none;
    return a && !none && a.message() == "missing" && same(a.category().name(), "mine") && a.value() == whole(1) && is_error_code_enum_v<Mine> && is_error_code_enum<Mine>::value;
}
CHECK("errc, error_condition, make_error_code, make_error_condition, is_error_condition_enum, is_error_condition_enum_v") {
    error_code a = make_error_code(errc::no_such_file_or_directory);
    error_condition b = make_error_condition(errc::no_such_file_or_directory);
    return a == b && a == errc::no_such_file_or_directory && a != errc::permission_denied && is_error_condition_enum<errc>::value && is_error_condition_enum_v<errc> && whole(1);
}
CHECK("system_error, generic_category, system_category") {
    try { throw system_error(whole(2), generic_category(), "open"); } catch (const system_error &e) {
        return e.code().value() == 2 && string(e.what()).starts_with("open: ") && same(system_category().name(), "system");
    }
}
