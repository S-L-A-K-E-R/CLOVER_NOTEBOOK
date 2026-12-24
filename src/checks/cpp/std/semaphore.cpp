#include <semaphore>
#include <chrono>
using namespace std;

CHECK("counting_semaphore, binary_semaphore") {
    counting_semaphore<4> places(whole(2));
    binary_semaphore one(1);
    places.acquire(), places.acquire();
    bool full = !places.try_acquire() && !places.try_acquire_for(chrono::milliseconds(1));
    places.release(2), one.acquire();
    return full && places.try_acquire() && !one.try_acquire() && places.max() >= 4;
}
