#include <spanstream>
using namespace std;

CHECK("spanstream, ispanstream, ospanstream") {
    char text[10] = {};
    ospanstream(text) << whole(42);
    int x;
    ispanstream(text) >> x;
    return x == 42;
}
