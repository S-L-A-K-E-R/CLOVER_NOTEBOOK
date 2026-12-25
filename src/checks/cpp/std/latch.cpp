#include <latch>
#include <thread>
#include <vector>
using namespace std;

CHECK("latch") {
    latch done(whole(3));
    done.count_down(2);
    bool open = !done.try_wait();
    done.arrive_and_wait(), done.wait();
    return open && done.try_wait();
}
CHECK("latch: between threads") {
    latch done(3);
    int count = 0;
    vector<jthread> all;
    for (int i = 0; i < whole(3); i++) all.emplace_back([&] { count++, done.count_down(); });
    done.wait();
    return count == 3;
}
