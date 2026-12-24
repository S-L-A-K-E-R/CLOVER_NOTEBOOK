#include <coroutine>
#include <exception>
#include <utility>
using namespace std;

struct Numbers {
    struct promise_type {
        int value;
        Numbers get_return_object() { return {coroutine_handle<promise_type>::from_promise(*this)}; }
        suspend_always initial_suspend() { return {}; }
        suspend_always final_suspend() noexcept { return {}; }
        suspend_always yield_value(int x) { return value = x, suspend_always(); }
        void return_void() {}
        void unhandled_exception() { terminate(); }
    };
    coroutine_handle<promise_type> handle;
    Numbers(coroutine_handle<promise_type> handle) : handle(handle) {}
    Numbers(Numbers &&other) : handle(exchange(other.handle, {})) {}
    ~Numbers() { if (handle) handle.destroy(); }
    bool next() { return handle.resume(), !handle.done(); }
};
static Numbers squares(int count) {
    for (int i = 1; i <= count; i++) co_yield i * i;
}
CHECK("coroutine_handle, suspend_always") {
    Numbers all = squares(whole(4));
    int sum = 0;
    while (all.next()) sum += all.handle.promise().value;
    return sum == 30 && all.handle.done() && coroutine_handle<>(all.handle) == coroutine_handle<>::from_address(all.handle.address());
}
struct Task {
    struct promise_type {
        int value = 0;
        Task get_return_object() { return {this}; }
        suspend_never initial_suspend() { return {}; }
        suspend_always final_suspend() noexcept { return {}; }
        void return_value(int x) { value = x; }
        void unhandled_exception() { value = -1; }
    };
    promise_type *promise;
};
struct Ready {
    int value;
    bool await_ready() { return true; }
    void await_suspend(coroutine_handle<>) {}
    int await_resume() { return value; }
};
static Task add(int a) { co_return a + co_await Ready{2}; }
static Task fail() {
    co_await suspend_never();
    throw 1;
    co_return 5;
}
CHECK("suspend_never, coroutine_traits, co_await, co_return") {
    static_assert(is_same_v<coroutine_traits<Task, int>::promise_type, Task::promise_type>);
    Task a = add(whole(3)), b = fail();
    bool right = a.promise->value == 5 && b.promise->value == -1;
    coroutine_handle<Task::promise_type>::from_promise(*a.promise).destroy(), coroutine_handle<Task::promise_type>::from_promise(*b.promise).destroy();
    return right;
}
CHECK("noop_coroutine, noop_coroutine_handle, noop_coroutine_promise") {
    noop_coroutine_handle nothing = noop_coroutine();
    nothing.resume();
    static_assert(is_same_v<noop_coroutine_handle, coroutine_handle<noop_coroutine_promise>>);
    return !nothing.done();
}
