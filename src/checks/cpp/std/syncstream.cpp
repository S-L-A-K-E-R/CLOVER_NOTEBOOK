#include <syncstream>
#include <iostream>
#include <sstream>
using namespace std;

CHECK("osyncstream, basic_osyncstream") {
    ostringstream target;
    osyncstream out(target);
    basic_osyncstream<char> &same_type = out;
    same_type << "a" << whole(1);
    bool waits = target.str().empty();
    out.emit();
    return waits && target.str() == "a1" && out.get_wrapped() == target.rdbuf();
}
CHECK("osyncstream: terminal") {
    // prints: one line
    osyncstream(cout) << "one " << "line" << flush;
    return 1;
}
CHECK("syncbuf, basic_syncbuf, wsyncbuf, wosyncstream") {
    stringbuf target;
    wostringstream wide;
    {
        syncbuf buffer(&target);
        basic_syncbuf<char> &same_type = buffer;
        same_type.sputc('x');
        wsyncbuf none;
        wosyncstream(wide) << L"w";
    }
    return target.str() == "x" && wide.str() == L"w";
}
