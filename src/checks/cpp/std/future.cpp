#include <future>
#include <chrono>
#include <stdexcept>
#include <thread>
using namespace std;

CHECK("promise, future, future_status") {
    promise<int> give;
    future<int> take = give.get_future();
    bool waits = take.wait_for(chrono::milliseconds(whole(1))) == future_status::timeout;
    give.set_value(5);
    return waits && take.wait_for(chrono::seconds(0)) == future_status::ready && take.get() == 5 && !take.valid();
}
CHECK("future: an exception") {
    promise<int> give;
    give.set_exception(make_exception_ptr(runtime_error("bad")));
    try { give.get_future().get(); } catch (const runtime_error &e) { return same(e.what(), "bad"); }
    return 0;
}
CHECK("shared_future") {
    promise<int> give;
    shared_future<int> a = give.get_future().share(), b = a;
    give.set_value(whole(3));
    return a.get() == 3 && b.get() == 3;
}
CHECK("packaged_task") {
    packaged_task<int(int)> task([](int x) { return x * 2; });
    future<int> result = task.get_future();
    task((int)whole(4));
    return result.get() == 8;
}
CHECK("async, launch: deferred") {
    int runs = 0;
    future<int> later = async(launch::deferred, [&](int x) { return runs++, x + 1; }, (int)whole(4));
    bool waits = !runs;
    return waits && later.get() == 5 && runs == 1;
}
CHECK("async, launch: async") {
    auto work = [](int x) { return x < 3 ? x : throw runtime_error("too large"); };
    future<int> a = async(launch::async, work, (int)whole(2)), b = async(work, 1), c = async(launch::async, work, 4);
    bool sum = a.get() + b.get() == 3;
    try { c.get(); } catch (const runtime_error &e) { return sum && same(e.what(), "too large"); }
    return 0;
}
CHECK("promise: between threads") {
    promise<int> give;
    future<int> take = give.get_future();
    jthread other([&] { this_thread::sleep_for(chrono::milliseconds(3)), give.set_value((int)whole(6)); });
    int asked = 0;
    while (take.wait_for(chrono::seconds(0)) != future_status::ready) asked++;
    return asked && take.get() == 6;
}
CHECK("future_error, future_errc, future_category, make_error_code, make_error_condition, is_error_code_enum") {
    promise<int> give;
    give.set_value(1);
    try { give.set_value(whole(2)); } catch (const future_error &e) {
        return e.code() == future_errc::promise_already_satisfied && e.code() == make_error_code(future_errc::promise_already_satisfied) && e.code().category() == future_category() &&
               e.code() == make_error_condition(future_errc::promise_already_satisfied) && is_error_code_enum<future_errc>::value;
    }
    return 0;
}
