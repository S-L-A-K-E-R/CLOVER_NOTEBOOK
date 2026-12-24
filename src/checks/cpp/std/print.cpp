#include <print>
#include <cstdio>
using namespace std;

CHECK("print, println") {
    // prints: 1 two 3.5\n[   7]\n
    print("{} {} ", whole(1), "two");
    println("{:.1f}", num(3.5));
    println(stdout, "[{:4}]", 7);
    println();
    return fflush(stdout) == 0;
}
CHECK("vprint_unicode, vprint_nonunicode") {
    // prints: caf\u00e9 5
    int x = whole(5);
    vprint_unicode("caf\u00e9 ", make_format_args());
    vprint_nonunicode("{}", make_format_args(x));
    return fflush(stdout) == 0;
}
