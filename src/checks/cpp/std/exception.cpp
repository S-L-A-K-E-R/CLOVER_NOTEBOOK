#include <exception>
#include <cstdlib>
#include <stdexcept>
#include <string>
using namespace std;

struct Mine : exception {
    const char *what() const noexcept override { return "mine"; }
};
CHECK("exception") {
    try { if (whole(1)) throw Mine(); } catch (const exception &e) { return same(e.what(), "mine"); }
    return 0;
}
CHECK("exception_ptr, current_exception, rethrow_exception, make_exception_ptr") {
    exception_ptr kept, made = make_exception_ptr(whole(5) ? 5 : 0);
    try { throw runtime_error("later"); } catch (...) { kept = current_exception(); }
    int sum = 0;
    try { rethrow_exception(made); } catch (int x) { sum += x; }
    try { rethrow_exception(kept); } catch (const runtime_error &e) { sum += same(e.what(), "later"); }
    return sum == 6 && !current_exception();
}
CHECK("nested_exception, throw_with_nested, rethrow_if_nested") {
    try {
        try { throw runtime_error("cause"); } catch (...) { throw_with_nested(logic_error("effect")); }
    } catch (const logic_error &e) {
        bool nested = dynamic_cast<const nested_exception *>(&e);
        try { rethrow_if_nested(e); } catch (const runtime_error &inner) { return nested && same(inner.what(), "cause"); }
    }
    return 0;
}
static int during = -1;
struct Watch { ~Watch() { during = uncaught_exceptions(); } };
CHECK("uncaught_exceptions") {
    try { Watch watch; throw 1; } catch (int) {}
    return during == 1 && !uncaught_exceptions();
}
CHECK("terminate_handler, set_terminate, get_terminate") {
    auto stop = [] {};
    terminate_handler before = set_terminate(stop);
    bool set = get_terminate() == (terminate_handler)stop;
    set_terminate(before);
    return set;
}
CHECK("terminate") {
    // exits: 3
    set_terminate([] { exit(3); });
    terminate();
}
CHECK("exceptions: objects are destroyed on the way") {
    string order;
    struct Note { string &to; char name; ~Note() { to += name; } };
    try { Note a{order, 'a'}; Note b{order, 'b'}; [&] { Note c{order, 'c'}; throw whole(1); }(); } catch (long long) { order += '!'; }
    return order == "cba!";
}
CHECK("bad_exception") {
    try { throw bad_exception(); } catch (const exception &e) { return e.what() != nullptr; }
}
