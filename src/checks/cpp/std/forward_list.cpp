#include <forward_list>
#include <memory_resource>
using namespace std;

CHECK("forward_list") {
    forward_list<int> a = {3, 1, (int)whole(2)};
    a.push_front(4), a.insert_after(a.before_begin(), 5), a.sort();
    bool sorted = a == forward_list{1, 2, 3, 4, 5};
    a.reverse(), a.pop_front(), a.erase_after(a.begin());
    return sorted && a == forward_list{4, 2, 1} && a.front() == 4;
}
CHECK("forward_list: merge, splice_after, unique, remove") {
    forward_list<int> a = {1, 3, 3}, b = {2}, c = {8};
    a.merge(b), a.unique(), a.splice_after(a.begin(), c), a.remove(3);
    return a == forward_list{1, 8, 2} && b.empty() && c.empty();
}
CHECK("erase, erase_if") {
    forward_list<int> a = {1, 2, 3, 2, 4};
    return erase(a, whole(2)) == 2 && erase_if(a, [](int x) { return x > 3; }) == 1 && a == forward_list{1, 3};
}
CHECK("pmr::forward_list") {
    pmr::monotonic_buffer_resource pool;
    pmr::forward_list<int> a({1, 2}, &pool);
    return a.front() == 1 && a.get_allocator().resource() == &pool;
}
