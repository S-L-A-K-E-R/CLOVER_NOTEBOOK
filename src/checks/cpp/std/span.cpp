#include <span>
#include <vector>
using namespace std;

static int total(span<const int> values) {
    int sum = 0;
    for (int x : values) sum += x;
    return sum;
}
CHECK("span") {
    int plain[] = {1, 2, 3, (int)whole(4)};
    vector<int> many = {5, 6};
    span<int> view = plain;
    view[0] = 10;
    return total(plain) == 19 && total(many) == 11 && view.size() == 4 && view.front() == 10 && view.back() == 4 && view.size_bytes() == 16;
}
CHECK("dynamic_extent, span: first, last, subspan") {
    int a[] = {1, 2, 3, 4, 5};
    span<int, 5> fixed = a;
    span<int> view = a;
    static_assert(decltype(fixed)::extent == 5 && decltype(view)::extent == dynamic_extent);
    return total(view.first(2)) == 3 && total(view.last(whole(2))) == 9 && total(view.subspan(1, 3)) == 9 && fixed.subspan<3>().size() == 2;
}
CHECK("as_bytes, as_writable_bytes") {
    unsigned a[] = {0x01020304};
    as_writable_bytes(span(a))[0] = byte{9};
    return a[0] == 0x01020309 && as_bytes(span(a)).size() == 4;
}
CHECK("ranges::enable_view, ranges::enable_borrowed_range") {
    return ranges::enable_view<span<int>> && ranges::enable_borrowed_range<span<int>>;
}
