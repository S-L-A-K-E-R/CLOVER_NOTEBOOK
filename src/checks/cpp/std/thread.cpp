#include <thread>
#include <chrono>
using namespace std;

CHECK("this_thread::sleep_for, this_thread::sleep_until, this_thread::yield, this_thread::get_id") {
    auto start = chrono::steady_clock::now();
    this_thread::sleep_for(chrono::milliseconds(whole(10)));
    this_thread::sleep_until(chrono::steady_clock::now() + chrono::milliseconds(10));
    this_thread::yield();
    return chrono::steady_clock::now() - start >= chrono::milliseconds(19) && this_thread::get_id() == this_thread::get_id();
}
CHECK("thread") {
    int x = 0;
    thread worker([&] { x = whole(5); });
    worker.join();
    return x == 5;
}
CHECK("jthread") {
    int x = 0;
    { jthread worker([&] { x = whole(5); }); }
    return x == 5;
}
CHECK("thread: without starting one") {
    thread none;
    return !none.joinable() && none.get_id() == thread::id() && thread::hardware_concurrency() <= whole(1);
}
