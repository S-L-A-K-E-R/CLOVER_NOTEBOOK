#include <condition_variable>
#include <chrono>
using namespace std;

CHECK("condition_variable, cv_status") {
    mutex m;
    condition_variable ready;
    unique_lock hold(m);
    ready.wait(hold, [] { return whole(1) == 1; }), ready.notify_one(), ready.notify_all();
    return ready.wait_for(hold, chrono::milliseconds(5)) == cv_status::timeout && !ready.wait_for(hold, chrono::milliseconds(1), [] { return false; });
}
CHECK("condition_variable_any") {
    mutex m;
    condition_variable_any ready;
    unique_lock hold(m);
    ready.notify_one();
    return ready.wait_for(hold, chrono::milliseconds(5)) == cv_status::timeout && hold.owns_lock();
}
CHECK("notify_all_at_thread_exit") {
    static condition_variable ready;
    static mutex m;
    notify_all_at_thread_exit(ready, unique_lock(m));
    return whole(1);
}
