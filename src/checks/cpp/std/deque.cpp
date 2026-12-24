#include <deque>
#include <memory_resource>
using namespace std;

CHECK("deque") {
    deque<int> a = {2, (int)whole(3)};
    a.push_front(1), a.emplace_back(4), a.insert(a.begin() + 2, 9);
    bool filled = a == deque{1, 2, 9, 3, 4} && a[2] == 9 && a.at(4) == 4;
    a.pop_front(), a.pop_back();
    return filled && a.front() == 2 && a.back() == 3 && a.size() == 3;
}
CHECK("deque: many values at both ends") {
    deque<int> a;
    for (int i = 1; i <= 5000; i++) a.push_back(i), a.push_front(-i);
    long long sum = 0;
    for (int x : a) sum += x;
    return a.size() == 10000 && !sum && a[0] == -5000 && a[9999] == 5000 && a[5000] == 1;
}
CHECK("erase, erase_if") {
    deque<int> a = {1, 2, 3, 2, 4};
    return erase(a, whole(2)) == 2 && erase_if(a, [](int x) { return x > 3; }) == 1 && a == deque{1, 3};
}
CHECK("pmr::deque") {
    pmr::monotonic_buffer_resource pool;
    pmr::deque<int> a(&pool);
    a.push_back(whole(5));
    return a.back() == 5 && a.get_allocator().resource() == &pool;
}
