#include <unordered_map>
#include <memory_resource>
#include <string>
using namespace std;

struct Point {
    int x, y;
    bool operator==(const Point &) const = default;
};
struct PointHash {
    size_t operator()(Point p) const { return p.x * 31 + p.y; }
};

CHECK("unordered_map") {
    unordered_map<string, int> a = {{"one", 1}, {"two", 2}};
    a["three"] = whole(3), a["one"]++;
    return a.size() == 3 && a.at("one") == 2 && a.find("three")->second == 3 && !a.contains("four") && a.erase("two") == 1;
}
CHECK("unordered_map: insert, try_emplace, insert_or_assign") {
    unordered_map<int, int> a;
    bool added = a.insert({1, 1}).second, again = a.emplace(1, 5).second;
    a.try_emplace(1, 7), a.try_emplace(2, 8), a.insert_or_assign(2, 9);
    return added && !again && a == unordered_map<int, int>{{1, 1}, {2, 9}};
}
CHECK("unordered_map: many keys, reserve, rehash, load_factor") {
    unordered_map<int, int> a;
    a.max_load_factor(0.5f), a.reserve(100);
    for (int i = 0; i < 10000; i++) a[i * 7] = i;
    bool found = true;
    for (int i = 0; i < 10000; i++) found &= a.at(i * 7) == i;
    return found && a.load_factor() <= 0.5f && a.bucket_count() >= 20000;
}
CHECK("unordered_map: a key type of your own") {
    unordered_map<Point, int, PointHash> a;
    a[{1, 2}] = whole(3);
    return a.at({1, 2}) == 3 && !a.count({2, 1});
}
CHECK("unordered_multimap") {
    unordered_multimap<int, int> a = {{1, 10}, {1, 20}, {2, 30}};
    auto [from, to] = a.equal_range(whole(1));
    int sum = 0;
    for (; from != to; ++from) sum += from->second;
    return sum == 30 && a.count(1) == 2;
}
CHECK("erase_if") {
    unordered_map<int, int> a = {{1, 1}, {2, 4}, {3, 9}};
    return erase_if(a, [](auto &item) { return item.second > 3; }) == 2 && a.size() == 1;
}
CHECK("pmr::unordered_map, pmr::unordered_multimap") {
    pmr::monotonic_buffer_resource pool;
    pmr::unordered_map<int, int> a(&pool);
    pmr::unordered_multimap<int, int> b(&pool);
    a[1] = 2, b.emplace(1, 2), b.emplace(1, 3);
    return a.at(1) == 2 && b.count(1) == 2 && a.get_allocator().resource() == &pool;
}
