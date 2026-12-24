#include <barrier>
using namespace std;

static int rounds;
CHECK("barrier") {
    barrier meet(whole(1), [] noexcept { rounds++; });
    meet.arrive_and_wait(), meet.arrive_and_wait(), meet.arrive_and_drop();
    return rounds == 3;
}
