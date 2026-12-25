#include <barrier>
#include <thread>
#include <vector>
using namespace std;

static int rounds;
CHECK("barrier") {
    barrier meet(whole(1), [] noexcept { rounds++; });
    meet.arrive_and_wait(), meet.arrive_and_wait(), meet.arrive_and_drop();
    return rounds == 3;
}
CHECK("barrier: between threads") {
    static int phase;
    phase = 0;
    int wrong = 0;
    barrier meet(3, [] noexcept { phase++; });
    {
        vector<jthread> all;
        for (int i = 0; i < whole(3); i++)
            all.emplace_back([&] { for (int k = 1; k <= 5; k++) meet.arrive_and_wait(), wrong += phase != k; });
    }
    return phase == 5 && !wrong;
}
