#include <algorithm>
#include <forward_list>
#include <functional>
#include <iterator>
#include <optional>
#include <random>
#include <string>
#include <vector>
using namespace std;
namespace r = std::ranges;

using Ints = vector<int>;
static bool even(int x) { return x % 2 == 0; }
/* Hides the values from the compiler, so that it cannot compute the result. */
static Ints ints(initializer_list<int> values) {
    Ints result;
    for (int x : values) result.push_back(whole(x));
    return result;
}

CHECK("all_of, any_of, none_of") {
    Ints a = ints({2, 4, 5});
    return !all_of(a.begin(), a.end(), even) && any_of(a.begin(), a.end(), even) && !none_of(a.begin(), a.end(), even);
}
CHECK("ranges::all_of, ranges::any_of, ranges::none_of") {
    Ints a = ints({2, 4, 5});
    return !r::all_of(a, even) && r::any_of(a, even) && !r::none_of(a, even);
}
CHECK("for_each, for_each_n") {
    Ints a = ints({1, 2, 3});
    int sum = 0;
    for_each(a.begin(), a.end(), [&](int x) { sum += x; });
    for_each_n(a.begin(), 2, [&](int x) { sum += x * 10; });
    return sum == 36;
}
CHECK("ranges::for_each, ranges::for_each_n, ranges::for_each_result, ranges::for_each_n_result, ranges::in_fun_result") {
    Ints a = ints({1, 2, 3});
    int sum = 0;
    auto add = [&](int x) { sum += x; };
    r::for_each_result<Ints::iterator, decltype(add)> all = r::for_each(a, add);
    r::for_each_n_result<Ints::iterator, decltype(add)> two = r::for_each_n(a.begin(), 2, add);
    static_assert(is_same_v<decltype(all), r::in_fun_result<Ints::iterator, decltype(add)>>);
    return sum == 9 && all.in == a.end() && *two.in == 3;
}
CHECK("find, find_if, find_if_not") {
    Ints a = ints({1, 2, 3});
    return *find(a.begin(), a.end(), 3) == 3 && *find_if(a.begin(), a.end(), even) == 2 && *find_if_not(a.begin(), a.end(), even) == 1 && find(a.begin(), a.end(), 9) == a.end();
}
CHECK("ranges::find, ranges::find_if, ranges::find_if_not") {
    struct Item { int id; };
    vector<Item> a = {{(int)whole(1)}, {2}};
    return r::find(a, 2, &Item::id)->id == 2 && r::find_if(a, even, &Item::id)->id == 2 && r::find_if_not(a, even, &Item::id)->id == 1;
}
CHECK("ranges::find_last, ranges::find_last_if, ranges::find_last_if_not") {
    Ints a = ints({1, 2, 1, 4, 5});
    return r::find_last(a, 1).begin() - a.begin() == 2 && *r::find_last_if(a, even).begin() == 4 && *r::find_last_if_not(a, even).begin() == 5;
}
CHECK("find_end, search, ranges::find_end, ranges::search") {
    Ints a = ints({1, 2, 3, 1, 2}), b = {1, 2};
    return find_end(a.begin(), a.end(), b.begin(), b.end()) - a.begin() == 3 && search(a.begin(), a.end(), b.begin(), b.end()) == a.begin() &&
           r::find_end(a, b).begin() - a.begin() == 3 && r::search(a, b).begin() == a.begin();
}
CHECK("find_first_of, ranges::find_first_of, adjacent_find, ranges::adjacent_find") {
    Ints a = ints({1, 2, 3, 3}), b = {3, 2};
    return *find_first_of(a.begin(), a.end(), b.begin(), b.end()) == 2 && *r::find_first_of(a, b) == 2 && adjacent_find(a.begin(), a.end()) - a.begin() == 2 &&
           r::adjacent_find(a) - a.begin() == 2;
}
CHECK("count, count_if, ranges::count, ranges::count_if") {
    Ints a = ints({1, 2, 1, 4});
    return count(a.begin(), a.end(), 1) == 2 && count_if(a.begin(), a.end(), even) == 2 && r::count(a, 1) == 2 && r::count_if(a, even) == 2;
}
CHECK("mismatch, equal, ranges::mismatch, ranges::mismatch_result, ranges::in_in_result, ranges::equal") {
    Ints a = ints({1, 2, 3}), b = ints({1, 5, 3});
    r::mismatch_result<Ints::iterator, Ints::iterator> found = r::mismatch(a, b);
    static_assert(is_same_v<decltype(found), r::in_in_result<Ints::iterator, Ints::iterator>>);
    return *mismatch(a.begin(), a.end(), b.begin()).second == 5 && !equal(a.begin(), a.end(), b.begin()) && *found.in1 == 2 && *found.in2 == 5 && r::equal(a, a);
}
CHECK("is_permutation, ranges::is_permutation") {
    Ints a = ints({1, 2, 3}), b = {3, 1, 2}, c = {3, 3, 1};
    return is_permutation(a.begin(), a.end(), b.begin()) && r::is_permutation(a, b) && !r::is_permutation(a, c);
}
CHECK("search_n, ranges::search_n") {
    Ints a = ints({1, 2, 2, 2});
    return search_n(a.begin(), a.end(), 2, 2) - a.begin() == 1 && r::search_n(a, 3, 2).begin() - a.begin() == 1 && r::search_n(a, 4, 2).empty();
}
CHECK("ranges::contains, ranges::contains_subrange, ranges::starts_with, ranges::ends_with") {
    Ints a = ints({1, 2, 3}), b = {2, 3}, c = {1, 2};
    return r::contains(a, 2) && r::contains_subrange(a, b) && r::starts_with(a, c) && r::ends_with(a, b) && !r::ends_with(a, c);
}
CHECK("ranges::fold_left, ranges::fold_left_with_iter, ranges::fold_left_with_iter_result, ranges::in_value_result") {
    Ints a = ints({1, 2, 3});
    r::fold_left_with_iter_result<Ints::iterator, int> result = r::fold_left_with_iter(a, 10, minus());
    static_assert(is_same_v<decltype(result), r::in_value_result<Ints::iterator, int>>);
    return r::fold_left(a, 0, [](int x, int y) { return x * 10 + y; }) == 123 && result.value == 4 && result.in == a.end();
}
CHECK("ranges::fold_right, ranges::fold_right_last, ranges::fold_left_first, ranges::fold_left_first_with_iter, ranges::fold_left_first_with_iter_result") {
    Ints a = ints({1, 2, 3});
    r::fold_left_first_with_iter_result<Ints::iterator, optional<int>> first = r::fold_left_first_with_iter(a, minus());
    return r::fold_right(a, 0, minus()) == 2 && r::fold_right_last(a, minus()) == 2 && r::fold_left_first(a, minus()) == -4 && *first.value == -4;
}
CHECK("ranges::out_value_result") {
    r::out_value_result<int *, long> result = {nullptr, (long)whole(4)};
    auto [out, value] = result;
    return !out && value == 4;
}
CHECK("copy, copy_n, copy_if, copy_backward") {
    Ints a = ints({1, 2, 3, 4}), b;
    copy(a.begin(), a.end(), back_inserter(b)), copy_n(a.begin(), 2, back_inserter(b)), copy_if(a.begin(), a.end(), back_inserter(b), even);
    copy_backward(a.begin(), a.begin() + 3, a.end());
    return b == Ints{1, 2, 3, 4, 1, 2, 2, 4} && a == Ints{1, 1, 2, 3};
}
CHECK("ranges::copy, ranges::copy_n, ranges::copy_if, ranges::copy_backward, ranges::in_out_result") {
    Ints a = ints({1, 2, 3, 4}), b(4);
    using Result = r::in_out_result<Ints::iterator, Ints::iterator>;
    static_assert(is_same_v<r::copy_result<Ints::iterator, Ints::iterator>, Result> && is_same_v<r::copy_n_result<Ints::iterator, Ints::iterator>, Result> &&
                  is_same_v<r::copy_if_result<Ints::iterator, Ints::iterator>, Result> && is_same_v<r::copy_backward_result<Ints::iterator, Ints::iterator>, Result>);
    Result all = r::copy(a, b.begin());
    bool copied = b == a && all.out == b.end();
    r::copy_if(a, b.begin(), even), r::copy_n(a.begin(), 1, b.begin() + 2), r::copy_backward(a.begin(), a.begin() + 1, b.end());
    return copied && b == Ints{2, 4, 1, 1};
}
CHECK("move, move_backward, ranges::move, ranges::move_backward") {
    vector<string> a = {"one", "two"}, b(2);
    static_assert(is_same_v<r::move_result<int *, int *>, r::move_backward_result<int *, int *>>);
    move(a.begin(), a.end(), b.begin());
    bool moved = b[1] == "two" && a[1].empty();
    r::move(b, a.begin()), move_backward(a.begin(), a.end(), b.end()), r::move_backward(b, a.end());
    return moved && a[0] == "one";
}
CHECK("swap_ranges, ranges::swap_ranges, iter_swap") {
    Ints a = ints({1, 2}), b = {3, 4};
    static_assert(is_same_v<r::swap_ranges_result<int *, int *>, r::in_in_result<int *, int *>>);
    swap_ranges(a.begin(), a.end(), b.begin()), iter_swap(a.begin(), a.begin() + 1);
    bool swapped = a == Ints{4, 3} && b == Ints{1, 2};
    r::swap_ranges(a, b);
    return swapped && a == Ints{1, 2};
}
CHECK("transform, ranges::transform, ranges::in_in_out_result") {
    Ints a = ints({1, 2, 3}), b(3), c(3);
    static_assert(is_same_v<r::unary_transform_result<int *, int *>, r::in_out_result<int *, int *>> &&
                  is_same_v<r::binary_transform_result<int *, int *, int *>, r::in_in_out_result<int *, int *, int *>>);
    transform(a.begin(), a.end(), b.begin(), [](int x) { return x * x; }), transform(a.begin(), a.end(), b.begin(), c.begin(), plus());
    bool made = b == Ints{1, 4, 9} && c == Ints{2, 6, 12};
    r::transform(a, b.begin(), negate()), r::transform(a, b, c.begin(), multiplies());
    return made && c == Ints{-1, -4, -9};
}
CHECK("replace, replace_if, replace_copy, replace_copy_if") {
    Ints a = ints({1, 2, 1, 4}), b, c;
    replace(a.begin(), a.end(), 1, 7), replace_if(a.begin(), a.end(), even, 0);
    replace_copy(a.begin(), a.end(), back_inserter(b), 7, 8), replace_copy_if(a.begin(), a.end(), back_inserter(c), even, 5);
    return a == Ints{7, 0, 7, 0} && b == Ints{8, 0, 8, 0} && c == Ints{7, 5, 7, 5};
}
CHECK("ranges::replace, ranges::replace_if, ranges::replace_copy, ranges::replace_copy_if") {
    Ints a = ints({1, 2, 1, 4}), b, c;
    static_assert(is_same_v<r::replace_copy_result<int *, int *>, r::replace_copy_if_result<int *, int *>>);
    r::replace(a, 1, 7), r::replace_if(a, even, 0), r::replace_copy(a, back_inserter(b), 7, 8), r::replace_copy_if(a, back_inserter(c), even, 5);
    return a == Ints{7, 0, 7, 0} && b == Ints{8, 0, 8, 0} && c == Ints{7, 5, 7, 5};
}
CHECK("fill, fill_n, generate, generate_n") {
    Ints a(4);
    int next = 0;
    fill(a.begin(), a.end(), whole(9)), fill_n(a.begin(), 1, 8);
    bool filled = a == Ints{8, 9, 9, 9};
    generate(a.begin(), a.end(), [&] { return ++next; }), generate_n(a.begin(), 1, [&] { return ++next; });
    return filled && a == Ints{5, 2, 3, 4};
}
CHECK("ranges::fill, ranges::fill_n, ranges::generate, ranges::generate_n") {
    Ints a(4);
    int next = 0;
    r::fill(a, whole(9)), r::fill_n(a.begin(), 1, 8);
    bool filled = a == Ints{8, 9, 9, 9};
    r::generate(a, [&] { return ++next; }), r::generate_n(a.begin(), 1, [&] { return ++next; });
    return filled && a == Ints{5, 2, 3, 4};
}
CHECK("remove, remove_if, remove_copy, remove_copy_if") {
    Ints a = ints({1, 2, 1, 4}), b, c;
    remove_copy(a.begin(), a.end(), back_inserter(b), 1), remove_copy_if(a.begin(), a.end(), back_inserter(c), even);
    a.erase(remove(a.begin(), a.end(), 1), a.end()), a.erase(remove_if(a.begin(), a.end(), [](int x) { return x > 3; }), a.end());
    return a == Ints{2} && b == Ints{2, 4} && c == Ints{1, 1};
}
CHECK("ranges::remove, ranges::remove_if, ranges::remove_copy, ranges::remove_copy_if") {
    Ints a = ints({1, 2, 1, 4}), b, c;
    static_assert(is_same_v<r::remove_copy_result<int *, int *>, r::remove_copy_if_result<int *, int *>>);
    r::remove_copy(a, back_inserter(b), 1), r::remove_copy_if(a, back_inserter(c), even);
    auto rest = r::remove(a, 1);
    a.erase(rest.begin(), rest.end()), a.erase(r::remove_if(a, [](int x) { return x > 3; }).begin(), a.end());
    return a == Ints{2} && b == Ints{2, 4} && c == Ints{1, 1};
}
CHECK("unique, unique_copy, ranges::unique, ranges::unique_copy") {
    Ints a = ints({1, 1, 2, 2, 1}), b, c, d = a;
    static_assert(is_same_v<r::unique_copy_result<int *, int *>, r::in_out_result<int *, int *>>);
    unique_copy(a.begin(), a.end(), back_inserter(b)), r::unique_copy(a, back_inserter(c));
    a.erase(unique(a.begin(), a.end()), a.end()), d.erase(r::unique(d).begin(), d.end());
    return a == Ints{1, 2, 1} && b == a && c == a && d == a;
}
CHECK("reverse, reverse_copy, rotate, rotate_copy") {
    Ints a = ints({1, 2, 3, 4}), b, c;
    reverse_copy(a.begin(), a.end(), back_inserter(b)), rotate_copy(a.begin(), a.begin() + 1, a.end(), back_inserter(c));
    reverse(a.begin(), a.end());
    auto middle = rotate(a.begin(), a.begin() + 3, a.end());
    return b == Ints{4, 3, 2, 1} && c == Ints{2, 3, 4, 1} && a == Ints{1, 4, 3, 2} && *middle == 4;
}
CHECK("ranges::reverse, ranges::reverse_copy, ranges::rotate, ranges::rotate_copy") {
    Ints a = ints({1, 2, 3, 4}), b, c;
    static_assert(is_same_v<r::reverse_copy_result<int *, int *>, r::rotate_copy_result<int *, int *>>);
    r::reverse_copy(a, back_inserter(b)), r::rotate_copy(a, a.begin() + 1, back_inserter(c)), r::reverse(a), r::rotate(a, a.begin() + 3);
    return b == Ints{4, 3, 2, 1} && c == Ints{2, 3, 4, 1} && a == Ints{1, 4, 3, 2};
}
CHECK("shift_left, shift_right, ranges::shift_left, ranges::shift_right") {
    Ints a = ints({1, 2, 3, 4}), b = a;
    shift_left(a.begin(), a.end(), 1), shift_right(b.begin(), b.end(), 2);
    bool shifted = a[0] == 2 && a[2] == 4 && b[2] == 1 && b[3] == 2;
    auto left = r::shift_left(a, 1);
    auto right = r::shift_right(b, 1);
    return shifted && *left.begin() == 3 && right.back() == 1;
}
CHECK("shuffle, sample, ranges::shuffle, ranges::sample") {
    Ints a = ints({1, 2, 3, 4, 5, 6}), b, c, d = a;
    mt19937 random(5);
    shuffle(a.begin(), a.end(), random), r::shuffle(d, random);
    sample(a.begin(), a.end(), back_inserter(b), 3, random), r::sample(a, back_inserter(c), 2, random);
    return r::is_permutation(a, d) && b.size() == 3 && c.size() == 2 && r::contains(a, c[1]);
}
CHECK("sort, stable_sort, is_sorted, is_sorted_until") {
    Ints a = ints({5, 1, 4, 2, 3});
    vector<pair<int, int>> b = {{2, 0}, {1, 1}, {2, 2}, {1, 3}};
    sort(a.begin(), a.end(), greater()), stable_sort(b.begin(), b.end(), [](auto x, auto y) { return x.first < y.first; });
    return a == Ints{5, 4, 3, 2, 1} && b[0].second == 1 && b[1].second == 3 && b[2].second == 0 && is_sorted(b.begin(), b.end()) && is_sorted_until(a.begin(), a.end()) == a.begin() + 1;
}
CHECK("sort: many values") {
    mt19937 random(whole(1));
    Ints a(100000);
    generate(a.begin(), a.end(), [&] { return (int)random(); });
    Ints b = a;
    sort(a.begin(), a.end()), stable_sort(b.begin(), b.end());
    return a == b && is_sorted(a.begin(), a.end());
}
CHECK("ranges::sort, ranges::stable_sort, ranges::is_sorted, ranges::is_sorted_until") {
    struct Item { int id; };
    vector<Item> a = {{(int)whole(3)}, {1}, {2}};
    r::sort(a, {}, &Item::id);
    bool up = r::is_sorted(a, {}, &Item::id);
    r::stable_sort(a, r::greater(), &Item::id);
    return up && a[0].id == 3 && r::is_sorted_until(a, {}, &Item::id) == a.begin() + 1;
}
CHECK("partial_sort, partial_sort_copy, nth_element") {
    Ints a = ints({5, 1, 4, 2, 3}), b(2), c = a;
    partial_sort_copy(a.begin(), a.end(), b.begin(), b.end()), partial_sort(a.begin(), a.begin() + 2, a.end()), nth_element(c.begin(), c.begin() + 2, c.end());
    return b == Ints{1, 2} && a[0] == 1 && a[1] == 2 && c[2] == 3;
}
CHECK("ranges::partial_sort, ranges::partial_sort_copy, ranges::nth_element") {
    Ints a = ints({5, 1, 4, 2, 3}), b(2), c = a;
    static_assert(is_same_v<r::partial_sort_copy_result<int *, int *>, r::in_out_result<int *, int *>>);
    r::partial_sort_copy(a, b), r::partial_sort(a, a.begin() + 2), r::nth_element(c, c.begin() + 2);
    return b == Ints{1, 2} && a[0] == 1 && a[1] == 2 && c[2] == 3;
}
CHECK("lower_bound, upper_bound, equal_range, binary_search") {
    Ints a = ints({1, 2, 2, 3});
    auto [from, to] = equal_range(a.begin(), a.end(), 2);
    return lower_bound(a.begin(), a.end(), 2) == from && upper_bound(a.begin(), a.end(), 2) == to && to - from == 2 && binary_search(a.begin(), a.end(), 3) && !binary_search(a.begin(), a.end(), 9);
}
CHECK("ranges::lower_bound, ranges::upper_bound, ranges::equal_range, ranges::binary_search") {
    Ints a = ints({1, 2, 2, 3});
    return r::lower_bound(a, 2) - a.begin() == 1 && r::upper_bound(a, 2) - a.begin() == 3 && r::equal_range(a, 2).size() == 2 && r::binary_search(a, 3);
}
CHECK("partition, stable_partition, partition_copy, is_partitioned, partition_point") {
    Ints a = ints({1, 2, 3, 4}), b, c, d = a;
    partition_copy(a.begin(), a.end(), back_inserter(b), back_inserter(c), even);
    stable_partition(a.begin(), a.end(), even), partition(d.begin(), d.end(), even);
    return b == Ints{2, 4} && c == Ints{1, 3} && a == Ints{2, 4, 1, 3} && is_partitioned(d.begin(), d.end(), even) && *partition_point(a.begin(), a.end(), even) == 1;
}
CHECK("ranges::partition, ranges::stable_partition, ranges::partition_copy, ranges::is_partitioned, ranges::partition_point, ranges::in_out_out_result") {
    Ints a = ints({1, 2, 3, 4}), b(2), c(2), d = a;
    static_assert(is_same_v<r::partition_copy_result<int *, int *, int *>, r::in_out_out_result<int *, int *, int *>>);
    auto ends = r::partition_copy(a, b.begin(), c.begin(), even);
    r::stable_partition(a, even), r::partition(d, even);
    return ends.out1 == b.end() && c == Ints{1, 3} && a == Ints{2, 4, 1, 3} && r::is_partitioned(d, even) && *r::partition_point(a, even) == 1;
}
CHECK("merge, inplace_merge, ranges::merge, ranges::inplace_merge") {
    Ints a = ints({1, 3}), b = {2, 4}, c, d, e = {1, 3, 2};
    static_assert(is_same_v<r::merge_result<int *, int *, int *>, r::in_in_out_result<int *, int *, int *>>);
    merge(a.begin(), a.end(), b.begin(), b.end(), back_inserter(c)), r::merge(a, b, back_inserter(d)), inplace_merge(e.begin(), e.begin() + 2, e.end());
    bool merged = c == Ints{1, 2, 3, 4} && d == c && e == Ints{1, 2, 3};
    e = {5, 1}, r::inplace_merge(e, e.begin() + 1);
    return merged && e == Ints{1, 5};
}
CHECK("includes, set_union, set_intersection, set_difference, set_symmetric_difference") {
    Ints a = ints({1, 2, 3}), b = {2, 3, 4}, c = {2}, u, i, d, s;
    set_union(a.begin(), a.end(), b.begin(), b.end(), back_inserter(u)), set_intersection(a.begin(), a.end(), b.begin(), b.end(), back_inserter(i));
    set_difference(a.begin(), a.end(), b.begin(), b.end(), back_inserter(d)), set_symmetric_difference(a.begin(), a.end(), b.begin(), b.end(), back_inserter(s));
    return includes(a.begin(), a.end(), c.begin(), c.end()) && u == Ints{1, 2, 3, 4} && i == Ints{2, 3} && d == Ints{1} && s == Ints{1, 4};
}
CHECK("ranges::includes, ranges::set_union, ranges::set_intersection, ranges::set_difference, ranges::set_symmetric_difference") {
    Ints a = ints({1, 2, 3}), b = {2, 3, 4}, u, i, d, s;
    static_assert(is_same_v<r::set_union_result<int *, int *, int *>, r::set_intersection_result<int *, int *, int *>> && is_same_v<r::set_difference_result<int *, int *>, r::in_out_result<int *, int *>> &&
                  is_same_v<r::set_symmetric_difference_result<int *, int *, int *>, r::in_in_out_result<int *, int *, int *>>);
    r::set_union(a, b, back_inserter(u)), r::set_intersection(a, b, back_inserter(i)), r::set_difference(a, b, back_inserter(d)), r::set_symmetric_difference(a, b, back_inserter(s));
    return !r::includes(a, b) && u == Ints{1, 2, 3, 4} && i == Ints{2, 3} && d == Ints{1} && s == Ints{1, 4};
}
CHECK("make_heap, push_heap, pop_heap, sort_heap, is_heap, is_heap_until") {
    Ints a = ints({3, 1, 4, 1, 5});
    make_heap(a.begin(), a.end());
    bool made = is_heap(a.begin(), a.end()) && a[0] == 5;
    a.push_back(9), push_heap(a.begin(), a.end()), pop_heap(a.begin(), a.end());
    bool popped = a.back() == 9 && is_heap_until(a.begin(), a.end()) >= a.end() - 1;
    a.pop_back(), sort_heap(a.begin(), a.end());
    return made && popped && a == Ints{1, 1, 3, 4, 5};
}
CHECK("ranges::make_heap, ranges::push_heap, ranges::pop_heap, ranges::sort_heap, ranges::is_heap, ranges::is_heap_until") {
    Ints a = ints({3, 1, 4, 1, 5});
    r::make_heap(a);
    bool made = r::is_heap(a) && r::is_heap_until(a) == a.end();
    a.push_back(9), r::push_heap(a), r::pop_heap(a), a.pop_back(), r::sort_heap(a);
    return made && a == Ints{1, 1, 3, 4, 5};
}
CHECK("min, max, minmax, min_element, max_element, minmax_element, clamp") {
    Ints a = ints({3, 1, 4});
    auto [low, high] = minmax_element(a.begin(), a.end());
    return min(a[0], a[1]) == 1 && max({3, a[2], 1}) == 4 && minmax(a[0], a[1]).first == 1 && *min_element(a.begin(), a.end()) == 1 && *max_element(a.begin(), a.end()) == 4 &&
           *low == 1 && *high == 4 && clamp(a[2], 0, 2) == 2;
}
CHECK("ranges::min, ranges::max, ranges::minmax, ranges::min_element, ranges::max_element, ranges::minmax_element, ranges::clamp, ranges::min_max_result") {
    Ints a = ints({3, 1, 4});
    r::minmax_result<int> both = r::minmax(a);
    r::minmax_element_result<Ints::iterator> places = r::minmax_element(a);
    static_assert(is_same_v<decltype(both), r::min_max_result<int>>);
    return r::min(a) == 1 && r::max(a) == 4 && both.min == 1 && both.max == 4 && *places.max == 4 && *r::min_element(a) == 1 && *r::max_element(a) == 4 && r::clamp(a[2], 0, 2) == 2;
}
CHECK("lexicographical_compare, lexicographical_compare_three_way, ranges::lexicographical_compare") {
    Ints a = ints({1, 2, 3}), b = {1, 3};
    return lexicographical_compare(a.begin(), a.end(), b.begin(), b.end()) && lexicographical_compare_three_way(a.begin(), a.end(), b.begin(), b.end()) < 0 && !r::lexicographical_compare(b, a);
}
CHECK("next_permutation, prev_permutation, ranges::next_permutation, ranges::prev_permutation, ranges::in_found_result") {
    Ints a = ints({1, 2, 3});
    int count = 1;
    while (next_permutation(a.begin(), a.end())) count++;
    prev_permutation(a.begin(), a.end());
    bool last = a == Ints{3, 2, 1};
    r::prev_permutation_result<Ints::iterator> before = r::prev_permutation(a);
    r::next_permutation_result<Ints::iterator> after = r::next_permutation(a);
    static_assert(is_same_v<decltype(before), r::in_found_result<Ints::iterator>>);
    return count == 6 && last && before.found && after.found && a == Ints{3, 2, 1};
}
