#include <semaphore>
#include <algorithm>
#include <chrono>
#include <thread>
#include <vector>
using namespace std;

CHECK("counting_semaphore, binary_semaphore") {
    counting_semaphore<4> places(whole(2));
    binary_semaphore one(1);
    places.acquire(), places.acquire();
    bool full = !places.try_acquire() && !places.try_acquire_for(chrono::milliseconds(1));
    places.release(2), one.acquire();
    return full && places.try_acquire() && !one.try_acquire() && places.max() >= 4;
}
CHECK("counting_semaphore: between threads") {
    counting_semaphore<2> places(2);
    int inside = 0, most = 0;
    {
        vector<jthread> all;
        for (int i = 0; i < whole(6); i++)
            all.emplace_back([&] { places.acquire(), most = max(most, ++inside), this_thread::sleep_for(chrono::milliseconds(1)), inside--, places.release(); });
    }
    return most == 2 && !inside;
}
