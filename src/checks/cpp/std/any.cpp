#include <any>
#include <string>
using namespace std;

CHECK("any, any_cast, make_any") {
    any a = (int)whole(3), b = string("a text that is too long for the object"), c = make_any<double>(2.5), none;
    any d = b;
    a = 'x';
    return any_cast<char>(a) == 'x' && any_cast<string &>(d).size() == 38 && !any_cast<int>(&c) && *any_cast<double>(&c) == 2.5 && !none.has_value() && b.type() == typeid(string);
}
CHECK("bad_any_cast") {
    any a = (int)whole(3);
    try { any_cast<double>(a); } catch (const bad_any_cast &) { return 1; }
    return 0;
}
