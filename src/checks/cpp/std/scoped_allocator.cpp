#include <scoped_allocator>
#include <memory_resource>
#include <string>
#include <vector>
using namespace std;

template <class T> struct Tagged {
    using value_type = T;
    int tag;
    Tagged(int tag = 0) : tag(tag) {}
    template <class U> Tagged(const Tagged<U> &other) : tag(other.tag) {}
    T *allocate(size_t n) { return allocator<T>().allocate(n); }
    void deallocate(T *p, size_t n) { allocator<T>().deallocate(p, n); }
    bool operator==(const Tagged &) const = default;
};
CHECK("scoped_allocator_adaptor") {
    using Row = vector<int, Tagged<int>>;
    vector<Row, scoped_allocator_adaptor<Tagged<Row>>> table(Tagged<Row>((int)whole(5)));
    table.emplace_back(3, 1);
    return table[0].get_allocator().tag == 5 && table[0].size() == 3 && table.get_allocator().outer_allocator().tag == 5;
}
