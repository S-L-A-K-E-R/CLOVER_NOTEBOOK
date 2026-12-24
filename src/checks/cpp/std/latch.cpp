#include <latch>
using namespace std;

CHECK("latch") {
    latch done(whole(3));
    done.count_down(2);
    bool open = !done.try_wait();
    done.arrive_and_wait(), done.wait();
    return open && done.try_wait();
}
