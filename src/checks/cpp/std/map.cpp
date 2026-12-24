#include <map>
#include <memory_resource>
#include <string>
using namespace std;

CHECK("map") {
    map<string, int> a = {{"pear", 3}, {"apple", 1}};
    a["fig"] = whole(2), a["fig"]++;
    string order;
    for (auto &[key, value] : a) order += key + to_string(value) + ' ';
    return order == "apple1 fig3 pear3 " && a.at("pear") == 3 && a.count("fig") && !a.contains("plum") && a.size() == 3;
}
CHECK("map: insert, emplace, try_emplace, insert_or_assign, erase") {
    map<int, string> a;
    bool added = a.insert({1, "a"}).second && a.emplace(2, "b").second, again = a.insert({1, "z"}).second;
    a.try_emplace(2, "z"), a.try_emplace(3, "c"), a.insert_or_assign(1, "x");
    return added && !again && a.erase(3) == 1 && a == map<int, string>{{1, "x"}, {2, "b"}};
}
CHECK("map: find, lower_bound, upper_bound, equal_range") {
    map<int, int> a = {{10, 1}, {20, 2}, {30, 3}};
    auto [from, to] = a.equal_range(20);
    return a.find(20)->second == 2 && a.find(whole(25)) == a.end() && a.lower_bound(11)->first == 20 &&
           a.upper_bound(20)->first == 30 && from->first == 20 && to->first == 30;
}
CHECK("map: extract and merge") {
    map<int, int> a = {{1, 10}, {2, 20}}, b = {{2, 5}, {3, 30}};
    auto node = a.extract(1);
    node.key() = 4, a.insert(move(node)), a.merge(b);
    return a.size() == 3 && a[4] == 10 && a[2] == 20 && b.size() == 1;
}
CHECK("map: at with a missing key") {
    map<int, int> a;
    try { return a.at(whole(1)); } catch (const out_of_range &) { return 1; }
}
CHECK("map: an order of your own and search without a key object") {
    map<string, int, greater<>> a = {{"a", 1}, {"b", 2}};
    return a.begin()->first == "b" && a.find(str("a"))->second == 1;
}
CHECK("multimap") {
    multimap<int, char> a = {{1, 'a'}, {2, 'b'}, {1, 'c'}};
    auto [from, to] = a.equal_range(whole(1));
    string found;
    for (; from != to; ++from) found += from->second;
    return found == "ac" && a.count(1) == 2 && a.erase(1) == 2 && a.size() == 1;
}
CHECK("erase_if") {
    map<int, int> a = {{1, 1}, {2, 4}, {3, 9}};
    return erase_if(a, [](auto &item) { return item.second > 3; }) == 2 && a.size() == 1;
}
CHECK("pmr::map, pmr::multimap") {
    pmr::monotonic_buffer_resource pool;
    pmr::map<int, int> a(&pool);
    pmr::multimap<int, int> b(&pool);
    a[1] = 2, b.emplace(1, 2), b.emplace(1, 3);
    return a.at(1) == 2 && b.count(1) == 2 && a.get_allocator().resource() == &pool;
}
