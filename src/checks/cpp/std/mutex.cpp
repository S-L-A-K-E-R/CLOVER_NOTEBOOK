#include <mutex>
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
