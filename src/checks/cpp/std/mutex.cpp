#include <mutex>
#include <chrono>
#include <functional>
#include <thread>
#include <vector>
using namespace std;

CHECK("mutex, lock_guard, unique_lock, scoped_lock") {
    mutex a, b;
    int count = 0;
    { lock_guard hold(a); count++; }
    { unique_lock hold(a); count += hold.owns_lock(); hold.unlock(); count += !hold.owns_lock(); }
    { scoped_lock hold(a, b); count++; }
    bool free = a.try_lock();
    a.unlock();
    return free && count == whole(4);
}
CHECK("recursive_mutex, timed_mutex, recursive_timed_mutex") {
    recursive_mutex a;
    timed_mutex b;
    recursive_timed_mutex c;
    a.lock(), a.lock(), a.unlock(), a.unlock();
    bool held = b.try_lock_for(chrono::milliseconds(whole(1))) && c.try_lock() && c.try_lock();
    b.unlock(), c.unlock(), c.unlock();
    return held;
}
CHECK("lock, try_lock, adopt_lock, defer_lock, try_to_lock, adopt_lock_t, defer_lock_t, try_to_lock_t") {
    mutex a, b;
    lock(a, b);
    { lock_guard hold(a, adopt_lock), other(b, adopt_lock); }
    unique_lock later(a, defer_lock), now(b, try_to_lock);
    static_assert(is_same_v<decltype(adopt_lock), const adopt_lock_t> && is_same_v<decltype(defer_lock), const defer_lock_t> && is_same_v<decltype(try_to_lock), const try_to_lock_t>);
    bool states = !later.owns_lock() && now.owns_lock();
    now.unlock();
    states = states && try_lock(a, b) == whole(-1);
    a.unlock(), b.unlock();
    return states;
}
CHECK("call_once, once_flag") {
    once_flag flag;
    int count = 0;
    for (int i = 0; i < whole(3); i++) call_once(flag, [&] { count++; });
    return count == 1;
}
CHECK("mutex: between threads") {
    mutex m;
    int count = 0;
    {
        vector<jthread> all;
        for (int i = 0; i < whole(8); i++)
            all.emplace_back([&] { for (int k = 0; k < 50; k++) { lock_guard hold(m); int old = count; this_thread::yield(); count = old + 1; } });
    }
    return count == 400;
}
CHECK("recursive_mutex: between threads") {
    recursive_mutex m;
    int count = 0;
    auto work = [&] { for (int k = 0; k < 20; k++) { lock_guard a(m), b(m); int old = count; this_thread::yield(); count = old + 1; } };
    { jthread a(work), b(work); }
    return count == whole(40);
}
CHECK("timed_mutex: between threads") {
    timed_mutex m;
    m.lock();
    bool gaveUp = false, got = false;
    thread a([&] { gaveUp = !m.try_lock_for(chrono::milliseconds(3)); }), b([&] { got = m.try_lock_for(chrono::seconds(9)); m.unlock(); });
    a.join(), m.unlock(), b.join();
    return gaveUp && got && whole(1);
}
CHECK("scoped_lock: in any order") {
    mutex a, b;
    int count = 0;
    auto work = [&](mutex &x, mutex &y) { for (int k = 0; k < 20; k++) { scoped_lock hold(x, y); this_thread::yield(), count++; } };
    { jthread one(work, ref(a), ref(b)), two(work, ref(b), ref(a)); }
    return count == whole(40);
}
CHECK("call_once: between threads") {
    once_flag flag;
    int count = 0, seen = 0;
    {
        vector<jthread> all;
        for (int i = 0; i < whole(4); i++) all.emplace_back([&] { call_once(flag, [&] { this_thread::sleep_for(chrono::milliseconds(1)), count++; }); seen += count; });
    }
    return count == 1 && seen == 4;
}
