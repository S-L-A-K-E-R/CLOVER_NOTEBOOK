#include <shared_mutex>
#include <chrono>
#include <mutex>
#include <thread>
#include <vector>
using namespace std;

CHECK("shared_mutex, shared_lock") {
    shared_mutex a;
    a.lock_shared();
    bool second = a.try_lock_shared(), alone = a.try_lock();
    a.unlock_shared(), a.unlock_shared();
    shared_lock hold(a);
    return second && !alone && hold.owns_lock() && whole(1);
}
CHECK("shared_timed_mutex") {
    shared_timed_mutex a;
    bool held = a.try_lock_shared_for(chrono::milliseconds(whole(1)));
    a.unlock_shared();
    return held;
}
CHECK("shared_mutex: between threads") {
    shared_mutex m;
    int count = 0, wrong = 0;
    {
        vector<jthread> all;
        for (int i = 0; i < whole(3); i++) {
            all.emplace_back([&] { for (int k = 0; k < 20; k++) { unique_lock hold(m); int old = count; this_thread::yield(); count = old + 1; } });
            all.emplace_back([&] { for (int k = 0; k < 20; k++) { shared_lock hold(m); int old = count; this_thread::yield(); wrong += count != old; } });
        }
    }
    return count == 60 && !wrong;
}
