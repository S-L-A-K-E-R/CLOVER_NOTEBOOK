#include <set>
#include <memory_resource>
using namespace std;

CHECK("set") {
    set<int> a = {3, 1, 2, 3};
    bool added = a.insert(whole(0)).second, again = a.insert(1).second;
    int order = 0;
    for (int x : a) order = order * 10 + x;
    return added && !again && order == 123 && a.size() == 4 && a.contains(3) && a.count(9) == 0;
}
CHECK("set: lower_bound, upper_bound, erase, extract, merge") {
    set<int> a = {10, 20, 30}, b = {20, 40};
    bool found = *a.lower_bound(15) == 20 && *a.upper_bound(20) == 30;
    a.erase(10), a.merge(b);
    auto node = a.extract(30);
    return found && node.value() == 30 && a == set{20, 40} && b == set{20};
}
CHECK("multiset") {
    multiset<int> a = {2, 1, 2};
    a.insert(whole(2));
    return a.count(2) == 3 && a.erase(2) == 3 && *a.begin() == 1;
}
CHECK("erase_if") {
    set<int> a = {1, 2, 3, 4};
    return erase_if(a, [](int x) { return x % 2; }) == 2 && a == set{2, 4};
}
CHECK("pmr::set, pmr::multiset") {
    pmr::monotonic_buffer_resource pool;
    pmr::set<int> a({1, 1}, &pool);
    pmr::multiset<int> b({1, 1}, &pool);
    return a.size() == 1 && b.size() == 2 && b.get_allocator().resource() == &pool;
}
