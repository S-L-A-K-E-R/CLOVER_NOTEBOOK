#include <thread>
#include <atomic>
#include <chrono>
#include <iostream>
#include <mutex>
#include <stdexcept>
#include <stop_token>
#include <string>
#include <vector>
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
CHECK("thread: many at once") {
    vector<thread> all;
    int sum = 0;
    for (int i = 0; i < whole(1000); i++) all.emplace_back([&sum](int x) { this_thread::yield(), sum += x; }, i);
    for (thread &one : all) one.join();
    return sum == 499500;
}
CHECK("thread: turns while others wait") {
    string order;
    thread late([&] { this_thread::sleep_for(chrono::milliseconds(20)), order += 'c'; });
    thread early([&] { this_thread::sleep_for(chrono::milliseconds(5)), order += 'b'; });
    thread first([&] { order += 'a'; });
    late.join(), early.join(), first.join();
    return order == "abc";
}
CHECK("thread: reading until another one writes") {
    atomic<bool> ready = false;
    atomic_flag flag;
    mutex m;
    bool plain = false;
    thread a([&] { while (!ready) {} flag.test_and_set(); });
    thread b([&] { while (!flag.test()) {} lock_guard hold(m); plain = true; });
    ready = true;
    for (;;) {
        lock_guard hold(m);
        if (plain) break;
    }
    a.join(), b.join();
    return plain && whole(1);
}
CHECK("thread: detach") {
    static atomic<int> done = 0;
    thread([] { done = 3, done.notify_all(); }).detach();
    done.wait(0);
    return done == whole(3);
}
static thread_local int own = 5;
struct Farewell {
    int *count;
    ~Farewell() { ++*count; }
};
CHECK("thread: thread_local") {
    static int ends = 0;
    own = 7;
    bool fresh = false, kept = false;
    thread other([&] {
        thread_local Farewell farewell{&ends};
        fresh = own == 5, own = 9;
        this_thread::sleep_for(chrono::milliseconds(2));
        kept = own == 9 && farewell.count;
    });
    this_thread::yield();
    bool mine = own == 7;
    other.join();
    return fresh && kept && mine && own == 7 && ends == whole(1);
}
CHECK("thread: exceptions that wait") {
    int right = 0;
    auto work = [&](int x) {
        try {
            try { throw x; } catch (int) { this_thread::sleep_for(chrono::milliseconds(6 - x)); throw; }
        } catch (int y) { right += x == y && !uncaught_exceptions(); }
    };
    { jthread a(work, 1), b(work, 2), c(work, 3); }
    return right == whole(3);
}
CHECK("thread: an exception that nothing catches") {
    // errors: what():  lost
    // traps: true
    thread([] { throw runtime_error("lost"); }).join();
    return 0;
}
CHECK("thread: a deadlock") {
    // errors: deadlock
    // traps: true
    mutex a, b;
    thread other([&] { lock_guard x(a); this_thread::yield(); lock_guard y(b); });
    lock_guard x(b);
    this_thread::yield();
    lock_guard y(a);
    other.join();
    return 0;
}
CHECK("thread: input while another one works") {
    // input: clover
    atomic<int> steps = 0;
    jthread other([&](stop_token stop) { while (!stop.stop_requested()) steps++, this_thread::sleep_for(chrono::milliseconds(1)); });
    string line;
    getline(cin, line);
    return line == "clover" && steps > 0;
}
CHECK("jthread: stop") {
    int turns = 0;
    {
        jthread worker([&](stop_token stop) { while (!stop.stop_requested()) turns++; });
        this_thread::sleep_for(chrono::milliseconds(3));
    }
    return turns > 0 && whole(1);
}
CHECK("thread: without starting one") {
    thread none;
    return !none.joinable() && none.get_id() == thread::id() && thread::hardware_concurrency() == whole(1);
}
