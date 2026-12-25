#include <stacktrace>
#include <format>
#include <sstream>
#include <string>
#include <unordered_set>
using namespace std;

[[gnu::noinline]] static stacktrace nested(int depth) {
    if (!depth) return stacktrace::current();
    stacktrace trace = nested(depth - 1);
    asm volatile("");
    return trace;
}
CHECK("stacktrace, stacktrace_entry") {
    stacktrace trace = nested(whole(3));
    int calls = 0;
    for (const stacktrace_entry &entry : trace) calls += entry.description().find("nested(int)") != string::npos;
    return calls == 4 && trace.size() > 4 && trace[0] && !stacktrace_entry() && trace.at(0).source_line() == 0 && trace[0].source_file().empty() && trace[0].native_handle();
}
CHECK("stacktrace: a part of it") {
    stacktrace one = stacktrace::current(0, 1), rest = stacktrace::current(1);
    return one.size() == 1 && rest.size() + 1 == stacktrace::current().size() && stacktrace::current(999).empty() && whole(1);
}
CHECK("stacktrace: comparing, printing and hashing") {
    stacktrace a = nested(whole(1)), b = a, c = nested(2);
    unordered_set<stacktrace> all = {a, b, c};
    unordered_set<stacktrace_entry> entries = {a[0], b[0]};
    ostringstream out;
    out << a << a[0];
    return a == b && a < c && all.size() == 2 && entries.size() == 1 && to_string(a).find("nested") != string::npos && out.str() == to_string(a) + to_string(a[0]) &&
           format("{}", a) == to_string(a) && format("{:>3}", stacktrace_entry()) == "   ";
}
CHECK("basic_stacktrace, pmr::stacktrace") {
    pmr::stacktrace trace = pmr::stacktrace::current();
    return is_same_v<stacktrace, basic_stacktrace<allocator<stacktrace_entry>>> && trace.begin() != trace.end() && whole(1);
}
