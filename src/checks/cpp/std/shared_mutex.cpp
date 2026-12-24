#include <shared_mutex>
#include <chrono>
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
