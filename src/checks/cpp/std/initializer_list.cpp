#include <initializer_list>
using namespace std;

static int total(initializer_list<int> values) {
    int sum = 0;
    for (int x : values) sum += x;
    return sum * 10 + (int)values.size();
}
CHECK("initializer_list") {
    auto some = {(int)whole(4), 5};
    return total({1, 2, 3}) == 63 && total({}) == 0 && *begin(some) == 4 && end(some) - some.begin() == 2;
}
