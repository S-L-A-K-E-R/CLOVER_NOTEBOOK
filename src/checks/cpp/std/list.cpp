#include <list>
#include <memory_resource>
using namespace std;

CHECK("list") {
    list<int> a = {3, 1, (int)whole(2)};
    a.push_front(4), a.push_back(0), a.sort();
    bool sorted = a == list{0, 1, 2, 3, 4};
    a.reverse(), a.pop_front(), a.pop_back();
    return sorted && a.front() == 3 && a.back() == 1 && a.size() == 3;
}
CHECK("list: splice, merge, unique, remove, remove_if") {
    list<int> a = {1, 3, 3, 5}, b = {2, 4}, c = {9};
    a.merge(b), a.unique();
    a.splice(a.begin(), c);
    a.remove(9), a.remove_if([](int x) { return x == 4; });
    return a == list{1, 2, 3, 5} && b.empty() && c.empty();
}
CHECK("list: insert and erase keep other positions") {
    list<int> a = {1, 2, 3};
    auto two = next(a.begin());
    a.insert(two, 7), a.erase(a.begin()), a.emplace(a.end(), 8);
    return *two == 2 && *prev(two) == 7 && a == list{7, 2, 3, 8};
}
CHECK("erase, erase_if") {
    list<int> a = {1, 2, 3, 2, 4};
    return erase(a, whole(2)) == 2 && erase_if(a, [](int x) { return x > 3; }) == 1 && a == list{1, 3};
}
CHECK("pmr::list") {
    pmr::monotonic_buffer_resource pool;
    pmr::list<int> a({1, 2}, &pool);
    return a.back() == 2 && a.get_allocator().resource() == &pool;
}
