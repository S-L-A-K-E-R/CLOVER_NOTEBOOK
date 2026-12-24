#include <bitset>
#include <string>
using namespace std;

CHECK("bitset") {
    bitset<8> a(whole(0b1011)), b("00000110");
    return (a & b) == 0b0010 && (a | b).to_string() == "00001111" && (a ^ b).count() == 3 && (~a).to_ulong() == 0xf4 &&
           (a << 2).to_ullong() == 0b101100 && a[3] && !a[2] && a.size() == 8;
}
CHECK("bitset: set, reset, flip, test, any, all, none") {
    bitset<100> a;
    bool none = a.none();
    a.set(99), a.flip(0);
    bool any = a.any() && a.test(99) && a.count() == 2;
    a.reset(99), a.set();
    try { return a.test(whole(100)); } catch (const out_of_range &) { return none && any && a.all(); }
}
