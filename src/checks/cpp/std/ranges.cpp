#include <ranges>
#include <algorithm>
#include <iterator>
#include <list>
#include <map>
#include <sstream>
#include <string>
#include <vector>
using namespace std;
namespace r = std::ranges;

using Ints = vector<int>;
static bool even(int x) { return x % 2 == 0; }
template <r::input_range Range> static bool is(Range &&range, initializer_list<int> expected) { return r::equal(range, expected); }
static Ints numbers() {
    Ints a;
    for (int i = 1; i <= 6; i++) a.push_back(whole(i));
    return a;
}

CHECK("views::filter, views::transform, filter_view, transform_view") {
    Ints a = numbers();
    r::filter_view evens(a, even);
    r::transform_view squares(a, [](int x) { return x * x; });
    return is(a | views::filter(even) | views::transform([](int x) { return x * 10; }), {20, 40, 60}) && is(evens, {2, 4, 6}) && squares[2] == 9;
}
CHECK("views::take, views::drop, views::take_while, views::drop_while") {
    Ints a = numbers();
    auto small = [](int x) { return x < 3; };
    return is(a | views::take(2), {1, 2}) && is(a | views::drop(4), {5, 6}) && is(a | views::take_while(small), {1, 2}) && is(a | views::drop_while(small) | views::take(1), {3});
}
CHECK("take_view, drop_view, take_while_view, drop_while_view, reverse_view, common_view") {
    Ints a = numbers();
    auto small = [](int x) { return x < 3; };
    return is(r::take_view(a, 1), {1}) && is(r::drop_view(a, 5), {6}) && is(r::take_while_view(a, small), {1, 2}) && is(r::drop_while_view(a, small), {3, 4, 5, 6}) &&
           r::reverse_view(a).front() == 6 && is(r::common_view(views::iota(1) | views::take_while(small)), {1, 2});
}
CHECK("views::iota, views::single, views::empty, views::repeat, iota_view, single_view, empty_view, repeat_view") {
    return is(views::iota(1, (int)whole(4)), {1, 2, 3}) && is(views::iota(5) | views::take(2), {5, 6}) && is(views::single(7), {7}) && views::empty<int>.empty() &&
           is(views::repeat(2, 3), {2, 2, 2}) && is(r::iota_view(0, 2), {0, 1}) && r::single_view(1).size() == 1 && r::empty_view<int>().empty() && r::repeat_view(4, 2).size() == 2;
}
CHECK("views::reverse, views::common, views::counted, views::all, views::all_t, ref_view, owning_view") {
    Ints a = numbers();
    r::ref_view same_values(a);
    r::owning_view own(Ints{1, 2});
    static_assert(is_same_v<views::all_t<Ints &>, r::ref_view<Ints>>);
    return is(a | views::reverse | views::take(2), {6, 5}) && is(views::counted(a.begin(), 2), {1, 2}) && r::size(views::common(a)) == 6 && &views::all(a).base() == &a &&
           same_values.size() == 6 && own.size() == 2;
}
CHECK("views::join, views::join_with, join_view, join_with_view") {
    vector<string> words = {"ab", "cd"};
    vector<Ints> lists = {{1}, {2, (int)whole(3)}};
    r::join_view all(lists);
    r::join_with_view with(lists, 0);
    return is(lists | views::join, {1, 2, 3}) && (words | views::join_with('-') | r::to<string>()) == "ab-cd" && is(all, {1, 2, 3}) && is(with, {1, 0, 2, 3});
}
CHECK("views::split, views::lazy_split, split_view, lazy_split_view") {
    string text = str("a,bc,d"), found;
    for (auto part : text | views::split(',')) found += string(part.begin(), part.end()) + '.';
    int count = 0;
    for (auto part : text | views::lazy_split(',')) count += !r::empty(part);
    return found == "a.bc.d." && count == 3 && r::distance(r::split_view(text, ',')) == 3 && r::distance(r::lazy_split_view(text, ',')) == 3;
}
CHECK("views::elements, views::keys, views::values, elements_view, keys_view, values_view") {
    map<int, int> a = {{1, 10}, {2, (int)whole(20)}};
    auto all = views::all(a);
    r::elements_view<decltype(all), 0> firsts(all);
    r::keys_view<decltype(all)> keys(all);
    r::values_view<decltype(all)> values(all);
    return is(a | views::keys, {1, 2}) && is(a | views::values, {10, 20}) && is(a | views::elements<1>, {10, 20}) && is(firsts, {1, 2}) && is(keys, {1, 2}) && is(values, {10, 20});
}
CHECK("views::zip, views::zip_transform, zip_view, zip_transform_view") {
    Ints a = {1, 2, (int)whole(3)};
    string b = "ab";
    string found;
    for (auto [x, y] : views::zip(a, b)) found += to_string(x) + y;
    return found == "1a2b" && is(views::zip_transform(plus(), a, a), {2, 4, 6}) && r::zip_view(a, b).size() == 2 && r::zip_transform_view(plus(), views::all(a), views::all(a)).size() == 3;
}
CHECK("views::adjacent, views::pairwise, views::adjacent_transform, views::pairwise_transform, adjacent_view, adjacent_transform_view") {
    Ints a = numbers();
    int sum = 0;
    for (auto [x, y, z] : a | views::adjacent<3>) sum += x * z;
    auto all = views::all(a);
    r::adjacent_view<decltype(all), 2> pairs(all);
    r::adjacent_transform_view<decltype(all), minus<>, 2> steps(all, minus());
    return sum == 3 + 8 + 15 + 24 && r::size(a | views::pairwise) == 5 && is(a | views::pairwise_transform(plus()), {3, 5, 7, 9, 11}) && is(a | views::adjacent_transform<2>(minus()), {-1, -1, -1, -1, -1}) &&
           pairs.size() == 5 && steps[0] == -1;
}
CHECK("views::chunk_by, views::stride, views::enumerate, chunk_by_view, stride_view, enumerate_view") {
    Ints a = {1, 2, 2, 1, (int)whole(5)};
    int weighted = 0;
    for (auto [i, x] : a | views::enumerate) weighted += i * x;
    return r::distance(a | views::chunk_by(less_equal())) == 2 && is(a | views::stride(2), {1, 2, 5}) && weighted == 2 + 4 + 3 + 20 &&
           r::distance(r::chunk_by_view(a, less())) == 3 && r::stride_view(a, 4).size() == 2 && r::enumerate_view(a).size() == 5;
}
CHECK("views::chunk, chunk_view") {
    Ints a = {1, 2, 3, 4, 5, (int)whole(6)};
    vector<int> sums;
    for (auto part : a | views::chunk(4)) sums.push_back(r::fold_left(part, 0, plus()));
    istringstream in(str("1 2 3"));
    for (auto part : views::istream<int>(in) | views::chunk(2)) { int sum = 0; for (int x : part) sum += x; sums.push_back(sum); }
    return sums == vector{10, 11, 3, 3} && (a | views::chunk(4)).size() == 2 && r::distance(r::chunk_view(a, 5)) == 2 && r::equal(*(a | views::chunk(4) | views::reverse).begin(), Ints{5, 6});
}
CHECK("views::slide, slide_view") {
    Ints a = {1, 2, 3, 4, 5, (int)whole(6)};
    vector<int> sums;
    for (auto part : a | views::slide(3)) sums.push_back(r::fold_left(part, 0, plus()));
    return sums == vector{6, 9, 12, 15} && r::slide_view(a, 7).empty() && (a | views::slide(2)).size() == 5;
}
CHECK("views::cartesian_product, cartesian_product_view") {
    Ints a = {1, 2, (int)whole(3)};
    string all, letters = "xy";
    for (auto [number, letter] : views::cartesian_product(a, letters)) all += to_string(number) + letter;
    auto [last, one] = *(views::cartesian_product(a, a) | views::reverse).begin();
    return all == "1x1y2x2y3x3y" && last == 3 && one == 3 && r::cartesian_product_view(a, a, a).size() == 27 && r::distance(views::cartesian_product()) == 1;
}
CHECK("views::as_rvalue, as_rvalue_view") {
    vector<string> a = {str("a long text that is moved out of its place")};
    auto b = a | views::as_rvalue | r::to<vector>();
    return b[0].size() == 42 && a[0].empty() && r::as_rvalue_view(b).size() == 1;
}
CHECK("views::as_const, as_const_view") {
    Ints a = {1, 2, (int)whole(3)};
    auto fixed = a | views::transform([&](int &x) -> int & { return x; }) | views::as_const;
    static_assert(is_same_v<r::range_reference_t<decltype(fixed)>, const int &> && r::constant_range<decltype(a | views::as_const)>);
    return r::equal(fixed, a) && r::as_const_view(views::all(a)).size() == 3;
}
CHECK("views::istream, istream_view, basic_istream_view, wistream_view") {
    istringstream in(str("1 2 3 4"));
    wistringstream wide(L"5");
    int sum = 0;
    for (int x : views::istream<int>(in) | views::take(2)) sum += x;
    static_assert(is_same_v<r::istream_view<int>, r::basic_istream_view<int, char>>);
    for (int x : r::wistream_view<int>(wide)) sum += x;
    return sum == 8;
}
CHECK("ranges::to, from_range, from_range_t") {
    auto a = views::iota(1, (int)whole(4)) | r::to<vector>();
    list<int> b(from_range, a);
    static_assert(is_same_v<decltype(from_range), const from_range_t>);
    return a == Ints{1, 2, 3} && b.size() == 3 && r::to<list<int>>(a) == b;
}
CHECK("subrange, subrange_kind, get, dangling, borrowed_iterator_t, borrowed_subrange_t") {
    Ints a = numbers();
    r::subrange part(a.begin() + 1, a.begin() + 3);
    auto [from, to] = part;
    static_assert(is_same_v<decltype(r::find(Ints(), 1)), r::dangling> && is_same_v<r::borrowed_iterator_t<Ints>, r::dangling> &&
                  is_same_v<r::borrowed_subrange_t<Ints &>, r::subrange<Ints::iterator, Ints::iterator, r::subrange_kind::sized>>);
    return part.size() == 2 && *from == 2 && *to == 4 && *r::get<0>(part) == 2;
}
struct Countdown : r::view_interface<Countdown> {
    int values[3] = {3, 2, 1};
    const int *begin() const { return values; }
    const int *end() const { return values + 3; }
};
struct Tens : r::range_adaptor_closure<Tens> {
    template <r::viewable_range Range> auto operator()(Range &&range) const { return views::transform((Range &&)range, [](int x) { return x * 10; }); }
};
CHECK("view_interface, view_base, range_adaptor_closure") {
    static_assert(r::view<Countdown> && !is_base_of_v<r::view_base, Ints> && r::enable_view<Countdown>);
    Countdown a;
    return a.size() == 3 && a.front() == 3 && a.back() == 1 && a[1] == 2 && is(a | Tens(), {30, 20, 10}) && is(a | (Tens() | Tens()), {300, 200, 100});
}
CHECK("range, view, borrowed_range, sized_range, input_range, output_range, forward_range, bidirectional_range, random_access_range, contiguous_range, common_range, viewable_range") {
    static_assert(r::range<Ints> && !r::range<int> && r::view<string_view> && !r::view<Ints> && r::borrowed_range<string_view> && r::sized_range<Ints> && r::input_range<Ints> &&
                  r::output_range<Ints, int> && r::forward_range<Ints> && r::bidirectional_range<list<int>> && !r::random_access_range<list<int>> && r::random_access_range<Ints> &&
                  r::contiguous_range<Ints> && r::common_range<Ints> && r::viewable_range<Ints &> && !r::disable_sized_range<Ints> && r::enable_borrowed_range<string_view>);
    return whole(1);
}
CHECK("iterator_t, sentinel_t, range_value_t, range_reference_t, range_difference_t, range_size_t, range_rvalue_reference_t, range_common_reference_t") {
    static_assert(is_same_v<r::iterator_t<Ints>, Ints::iterator> && is_same_v<r::sentinel_t<Ints>, Ints::iterator> && is_same_v<r::range_value_t<Ints>, int> && is_same_v<r::range_reference_t<Ints>, int &> &&
                  is_same_v<r::range_difference_t<Ints>, ptrdiff_t> && is_same_v<r::range_size_t<Ints>, size_t> && is_same_v<r::range_rvalue_reference_t<Ints>, int &&> &&
                  is_same_v<r::range_common_reference_t<Ints>, int &>);
    return whole(1);
}
CHECK("elements_of") {
    Ints a = numbers();
    return &r::elements_of(a).range == &a;
}
CHECK("views::concat, concat_view, views::indices") {
    // standard: c++26
    Ints a = {1, 2}, b = {(int)whole(3)};
    return is(views::concat(a, b), {1, 2, 3}) && r::concat_view(views::all(a), views::all(b)).size() == 3 && r::size(views::indices(a.size())) == 2;
}
