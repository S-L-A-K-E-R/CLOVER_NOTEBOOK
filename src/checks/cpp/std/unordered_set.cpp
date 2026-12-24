#include <unordered_set>
#include <memory_resource>
#include <string>
using namespace std;

CHECK("unordered_set") {
    unordered_set<string> a = {"b", "a", "b"};
    a.insert(str("c"));
    return a.size() == 3 && a.contains("c") && !a.count("d") && a.erase("a") == 1 && a == unordered_set<string>{"c", "b"};
}
CHECK("unordered_set: many values") {
    unordered_set<int> a;
    for (int i = 0; i < 20000; i++) a.insert(i % 5000 * 3);
    int found = 0;
    for (int x : a) found += x % 3 == 0;
    return a.size() == 5000 && found == 5000 && !a.contains(whole(1));
}
CHECK("unordered_multiset") {
    unordered_multiset<int> a = {2, 1, 2};
    return a.count(whole(2)) == 2 && a.erase(2) == 2 && a.size() == 1;
}
CHECK("erase_if") {
    unordered_set<int> a = {1, 2, 3, 4};
    return erase_if(a, [](int x) { return x % 2; }) == 2 && a.contains(4);
}
CHECK("pmr::unordered_set, pmr::unordered_multiset") {
    pmr::monotonic_buffer_resource pool;
    pmr::unordered_set<int> a(&pool);
    pmr::unordered_multiset<int> b(&pool);
    a.insert(1), a.insert(1), b.insert(1), b.insert(1);
    return a.size() == 1 && b.size() == 2 && b.get_allocator().resource() == &pool;
}
