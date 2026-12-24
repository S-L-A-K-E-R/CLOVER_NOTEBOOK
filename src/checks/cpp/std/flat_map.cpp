#include <flat_map>
#include <string>
using namespace std;

CHECK("flat_map") {
    flat_map<int, string> a = {{3, "c"}, {1, "a"}};
    a[whole(2)] = "b", a.insert({1, "z"}), a.insert_or_assign(3, "x");
    return a.size() == 3 && a.keys() == vector{1, 2, 3} && a.at(1) == "a" && a.at(3) == "x" && a.erase(2) == 1 && !a.contains(2);
}
CHECK("sorted_unique, sorted_unique_t") {
    flat_map<int, int> a(sorted_unique_t{}, {1, 2}, {10, 20}), b(sorted_unique, {{1, 10}, {2, 20}});
    return a == b && a.lower_bound(2)->second == 20;
}
CHECK("flat_multimap, sorted_equivalent, sorted_equivalent_t") {
    flat_multimap<int, int> a = {{2, 1}, {1, 1}, {2, 3}}, b(sorted_equivalent, {{1, 1}, {1, 2}});
    static_assert(is_same_v<decltype(sorted_equivalent), const sorted_equivalent_t>);
    return a.count(whole(2)) == 2 && a.begin()->first == 1 && b.size() == 2;
}
CHECK("erase_if") {
    flat_map<int, int> a = {{1, 1}, {2, 4}, {3, 9}};
    return erase_if(a, [](auto item) { return item.second > 3; }) == 2 && a.size() == 1;
}
