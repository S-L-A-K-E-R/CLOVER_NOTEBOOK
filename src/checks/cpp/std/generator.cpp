#include <generator>
#include <algorithm>
#include <list>
#include <memory_resource>
#include <ranges>
#include <stdexcept>
#include <string>
#include <vector>
using namespace std;

static generator<int> count(int to) {
    for (int i = 1; i <= to; i++) co_yield i;
}
struct Tree {
    int value;
    Tree *left = nullptr, *right = nullptr;
    generator<int> all() const {
        if (left) co_yield ranges::elements_of(left->all());
        co_yield value;
        if (right) co_yield ranges::elements_of(right->all());
    }
};
CHECK("generator") {
    int sum = 0;
    for (int x : count(whole(4))) sum += x;
    static_assert(ranges::input_range<generator<int>> && ranges::view<generator<int>>);
    return sum == 10 && ranges::equal(count(9) | views::filter([](int x) { return x % 4 == 0; }), vector{4, 8});
}
CHECK("ranges::elements_of") {
    Tree one{1}, three{3}, two{(int)whole(2), &one, &three}, five{5}, four{4, &two, &five};
    vector<int> all;
    for (int x : four.all()) all.push_back(x);
    auto lists = []() -> generator<const int &> { co_yield 0; co_yield ranges::elements_of(list{7, 8}); };
    return all == vector{1, 2, 3, 4, 5} && ranges::equal(lists(), vector{0, 7, 8});
}
CHECK("generator: references and text") {
    auto words = []() -> generator<const string &> { string a = str("clover"); co_yield a; co_yield a + "s"; };
    string all;
    for (const string &word : words()) all += word;
    return all == "cloverclovers";
}
CHECK("generator: exceptions") {
    auto fails = []() -> generator<int> { co_yield 1; throw runtime_error("stop"); };
    auto outer = [&]() -> generator<int> { co_yield ranges::elements_of(fails()); };
    int seen = 0;
    try { for (int x : outer()) seen += x; } catch (const runtime_error &e) { return seen == whole(1) && same(e.what(), "stop"); }
    return 0;
}
CHECK("pmr::generator") {
    auto numbers = [](allocator_arg_t, pmr::polymorphic_allocator<>, int to) -> pmr::generator<int> { for (int i = 0; i < to; i++) co_yield i; };
    byte room[2000];
    pmr::monotonic_buffer_resource memory(room, sizeof room, pmr::null_memory_resource());
    int sum = 0;
    for (int x : numbers(allocator_arg, &memory, whole(4))) sum += x;
    return sum == 6;
}
