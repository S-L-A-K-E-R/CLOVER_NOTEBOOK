#include <vector>
#include <memory>
#include <memory_resource>
using namespace std;

CHECK("vector") {
    vector<int> a, b(3, whole(7)), c = {1, 2, 3}, d(c.begin() + 1, c.end());
    return a.empty() && b.size() == 3 && b[2] == 7 && d.front() == 2 && d.back() == 3 && c.data()[0] == 1 && d == vector{2, 3};
}
CHECK("vector: push_back, emplace_back, insert, pop_back") {
    vector<pair<int, int>> a;
    a.push_back({1, 2});
    a.emplace_back(3, 4);
    a.insert(a.begin(), {5, 6});
    a.emplace(a.begin() + 1, 7, 8);
    a.pop_back();
    return a.size() == 3 && a[0].first == 5 && a[1].second == 8 && a[2].first == 1;
}
CHECK("vector: reserve, capacity, resize, shrink_to_fit, clear, assign, swap") {
    vector<int> a = {1}, b;
    a.reserve(whole(100));
    int *place = a.data();
    a.resize(50, 9);
    bool kept = a.data() == place && a.capacity() >= 100 && a[49] == 9;
    a.clear(), a.shrink_to_fit();
    b.assign(4, 3), a.swap(b);
    return kept && a.size() == 4 && b.empty() && a.max_size() > 1000;
}
CHECK("vector: at outside the vector") {
    vector<int> a(3);
    try { return a.at(whole(3)); } catch (const out_of_range &) { return 1; }
}
CHECK("vector: objects that can only move") {
    vector<unique_ptr<int>> a;
    for (int i = 0; i < 20; i++) a.push_back(make_unique<int>(i));
    auto b = move(a);
    return a.empty() && *b[19] == 19;
}
CHECK("vector: bool") {
    vector<bool> a(70);
    a[69] = true, a.flip();
    return !a[69] && a[0] && a.size() == 70;
}
CHECK("erase, erase_if") {
    vector<int> a = {1, 2, 3, 2, 4, (int)whole(6)};
    a.erase(a.begin());
    return erase(a, 2) == 2 && erase_if(a, [](int x) { return x % 2 == 0; }) == 2 && a == vector{3};
}
CHECK("pmr::vector") {
    byte room[256];
    pmr::monotonic_buffer_resource pool(room, sizeof room);
    pmr::vector<int> a({1, 2, 3}, &pool);
    return a.size() == 3 && (byte *)a.data() >= room && (byte *)a.data() < room + 256;
}
