#include <array>
using namespace std;

CHECK("array") {
    array<int, 3> a = {1, 2, (int)whole(3)};
    int sum = 0;
    for (int x : a) sum += x;
    return sum == 6 && a.size() == 3 && a.front() == 1 && a.back() == 3 && a.at(1) == 2 && a.data()[2] == 3 && !a.empty();
}
CHECK("array: fill, swap, comparisons and get") {
    array<int, 2> a, b = {5, 6};
    a.fill(whole(4));
    bool less = a < b;
    a.swap(b);
    return less && a[1] == 6 && get<0>(b) == 4 && a != b && *a.rbegin() == 6;
}
CHECK("array: at outside the array") {
    array<int, 2> a = {1, 2};
    try { return a.at(whole(2)) == 0; } catch (const exception &) { return 1; }
}
CHECK("to_array") {
    auto a = to_array({(int)whole(7), 8, 9});
    auto text = to_array("hi");
    return a.size() == 3 && a[0] == 7 && text.size() == 3 && text[1] == 'i';
}
