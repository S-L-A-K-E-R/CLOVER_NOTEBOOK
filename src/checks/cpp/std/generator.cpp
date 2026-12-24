#include <generator>
using namespace std;

static generator<int> count(int to) {
    for (int i = 1; i <= to; i++) co_yield i;
}
CHECK("generator") {
    int sum = 0;
    for (int x : count(whole(4))) sum += x;
    return sum == 10;
}
