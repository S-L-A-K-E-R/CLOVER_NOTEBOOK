#include <condition_variable>
#include <chrono>
#include <mutex>
#include <queue>
#include <stop_token>
#include <thread>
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
CHECK("condition_variable: between threads") {
    mutex m;
    condition_variable ready;
    queue<int> jobs;
    int sum = 0;
    thread worker([&] {
        for (;;) {
            unique_lock hold(m);
            ready.wait(hold, [&] { return !jobs.empty(); });
            int job = jobs.front();
            jobs.pop();
            if (!job) return;
            sum += job;
        }
    });
    for (int i = whole(10); i >= 0; i--) {
        { lock_guard hold(m); jobs.push(i); }
        ready.notify_one();
    }
    worker.join();
    return sum == 55;
}
CHECK("condition_variable_any: with a stop_token") {
    mutex m;
    condition_variable_any ready;
    bool result = true;
    {
        jthread worker([&](stop_token stop) { unique_lock hold(m); result = ready.wait(hold, stop, [] { return false; }); });
        this_thread::sleep_for(chrono::milliseconds(1));
    }
    return !result && whole(1);
}
