#include <flat_set>
#include <vector>
using namespace std;

CHECK("flat_set") {
    flat_set<int> a = {3, 1, 3};
    a.insert(whole(2));
    return a.size() == 3 && *a.begin() == 1 && a.contains(2) && a.erase(1) == 1 && move(a).extract() == vector{2, 3};
}
CHECK("sorted_unique, sorted_unique_t") {
    flat_set<int> a(sorted_unique, {1, 2, 3}), b(sorted_unique_t{}, vector{1, 2, 3});
    return a == b && *a.upper_bound(2) == 3;
}
CHECK("flat_multiset, sorted_equivalent, sorted_equivalent_t") {
    flat_multiset<int> a = {2, 1, 2}, b(sorted_equivalent, {1, 1}), c(sorted_equivalent_t{}, {1, 1});
    return a.count(whole(2)) == 2 && b == c;
}
CHECK("erase_if") {
    flat_set<int> a = {1, 2, 3, 4};
    return erase_if(a, [](int x) { return x % 2; }) == 2 && a.size() == 2;
}
