#include <iterator>
#include <forward_list>
#include <functional>
#include <list>
#include <sstream>
#include <string>
#include <vector>
using namespace std;

using Ints = vector<int>;
using At = Ints::iterator;
CHECK("begin, end, cbegin, cend, rbegin, rend, crbegin, crend, size, ssize, empty, data") {
    int a[] = {1, 2, (int)whole(3)};
    return *begin(a) == 1 && end(a) - begin(a) == 3 && *cbegin(a) == 1 && cend(a) == a + 3 && *rbegin(a) == 3 && rend(a) - rbegin(a) == 3 && *crbegin(a) == 3 && crend(a) != crbegin(a) &&
           size(a) == 3 && ssize(a) == 3 && !empty(a) && data(a) == a;
}
CHECK("advance, distance, next, prev") {
    list<int> a = {1, 2, 3, 4};
    auto at = a.begin();
    advance(at, whole(2));
    return *at == 3 && *next(at) == 4 && *prev(at, 2) == 1 && distance(a.begin(), at) == 2;
}
CHECK("ranges::advance, ranges::distance, ranges::next, ranges::prev") {
    list<int> a = {1, 2, 3, 4};
    auto at = a.begin();
    ranges::advance(at, whole(2));
    return *at == 3 && *ranges::next(at) == 4 && *ranges::prev(at) == 2 && ranges::distance(a) == 4 && ranges::next(at, 9, a.end()) == a.end();
}
CHECK("back_inserter, front_inserter, inserter, back_insert_iterator, front_insert_iterator, insert_iterator") {
    list<int> a;
    back_insert_iterator<list<int>> back = back_inserter(a);
    front_insert_iterator<list<int>> front = front_inserter(a);
    *back++ = 2, *front++ = (int)whole(1);
    insert_iterator<list<int>> middle = inserter(a, next(a.begin()));
    *middle++ = 5, *middle++ = 6;
    return a == list{1, 5, 6, 2};
}
CHECK("reverse_iterator, make_reverse_iterator") {
    Ints a = {1, 2, 3};
    reverse_iterator<At> last(a.end());
    return *last == 3 && last[whole(2)] == 1 && *make_reverse_iterator(a.begin() + 1) == 1 && last.base() == a.end();
}
CHECK("move_iterator, make_move_iterator, move_sentinel") {
    vector<string> a = {str("a text too long to be stored in place")}, b(make_move_iterator(a.begin()), make_move_iterator(a.end()));
    move_iterator<vector<string>::iterator> from(a.begin());
    return a[0].empty() && b[0].size() == 37 && from != move_sentinel(a.end());
}
CHECK("istream_iterator, ostream_iterator") {
    istringstream in(str("3 4 5"));
    ostringstream out;
    int sum = 0;
    ostream_iterator<int> write(out, ", ");
    for (istream_iterator<int> at(in), end; at != end; ++at) sum += *at, *write++ = *at;
    return sum == 12 && out.str() == "3, 4, 5, ";
}
CHECK("istreambuf_iterator, ostreambuf_iterator") {
    istringstream in(str("a b\n"));
    ostringstream out;
    string all(istreambuf_iterator<char>(in), {});
    ostreambuf_iterator<char> write(out);
    *write++ = 'x';
    return all == "a b\n" && out.str() == "x" && !write.failed();
}
CHECK("counted_iterator, default_sentinel, default_sentinel_t, common_iterator, unreachable_sentinel, unreachable_sentinel_t") {
    Ints a = {1, 2, 3};
    counted_iterator at(a.begin(), whole(2));
    common_iterator<counted_iterator<At>, default_sentinel_t> first = at, last = default_sentinel;
    int sum = 0;
    for (; at != default_sentinel; ++at) sum += *at;
    static_assert(is_same_v<decltype(unreachable_sentinel), const unreachable_sentinel_t>);
    return sum == 3 && *first == 1 && first != last && a.begin() != unreachable_sentinel;
}
struct Count {
    using iterator_category = input_iterator_tag;
    using value_type = int;
    using difference_type = ptrdiff_t;
    using pointer = const int *;
    using reference = int;
    int at = 0;
    int operator*() const { return at; }
    Count &operator++() { return ++at, *this; }
    Count operator++(int) { return Count{at++}; }
    bool operator==(const Count &) const = default;
};
CHECK("iterator_traits, input_iterator_tag, output_iterator_tag, forward_iterator_tag, bidirectional_iterator_tag, random_access_iterator_tag, contiguous_iterator_tag") {
    static_assert(is_same_v<iterator_traits<At>::iterator_category, random_access_iterator_tag> && is_same_v<iterator_traits<list<int>::iterator>::iterator_category, bidirectional_iterator_tag> &&
                  is_same_v<iterator_traits<forward_list<int>::iterator>::iterator_category, forward_iterator_tag> && is_same_v<back_insert_iterator<Ints>::iterator_category, output_iterator_tag> &&
                  is_same_v<iterator_traits<int *>::iterator_concept, contiguous_iterator_tag> && is_same_v<iterator_traits<Count>::iterator_category, input_iterator_tag>);
    Ints a(Count{(int)whole(2)}, Count{5});
    return a == Ints{2, 3, 4};
}
CHECK("input_iterator, output_iterator, forward_iterator, bidirectional_iterator, random_access_iterator, contiguous_iterator, input_or_output_iterator, sentinel_for, sized_sentinel_for") {
    using Node = list<int>::iterator;
    static_assert(input_iterator<Count> && !output_iterator<Count, int> && output_iterator<At, int> && forward_iterator<Node> && bidirectional_iterator<Node> && !random_access_iterator<Node> &&
                  random_access_iterator<At> && contiguous_iterator<int *> && input_or_output_iterator<Count> && sentinel_for<At, At> && sized_sentinel_for<At, At> && !sized_sentinel_for<Node, Node> &&
                  !disable_sized_sentinel_for<At, At>);
    return whole(1);
}
CHECK("incrementable, weakly_incrementable, indirectly_readable, indirectly_writable, permutable, mergeable, sortable") {
    static_assert(incrementable<int> && weakly_incrementable<Count> && indirectly_readable<At> && indirectly_writable<At, int> && !indirectly_writable<const int *, int> && permutable<At> &&
                  mergeable<At, At, At> && sortable<At>);
    return whole(1);
}
CHECK("indirect_unary_predicate, indirect_binary_predicate, indirectly_unary_invocable, indirectly_regular_unary_invocable, indirect_equivalence_relation, indirect_strict_weak_order") {
    using Test = bool (*)(int);
    static_assert(indirect_unary_predicate<Test, At> && indirect_binary_predicate<less<>, At, At> && indirectly_unary_invocable<Test, At> && indirectly_regular_unary_invocable<Test, At> &&
                  indirect_equivalence_relation<equal_to<>, At> && indirect_strict_weak_order<less<>, At>);
    return whole(1);
}
CHECK("indirectly_movable, indirectly_movable_storable, indirectly_copyable, indirectly_copyable_storable, indirectly_swappable, indirectly_comparable") {
    static_assert(indirectly_movable<At, At> && indirectly_movable_storable<At, At> && indirectly_copyable<At, At> && indirectly_copyable_storable<At, At> && indirectly_swappable<At> &&
                  indirectly_comparable<At, At, equal_to<>>);
    return whole(1);
}
CHECK("iter_value_t, iter_reference_t, iter_difference_t, iter_rvalue_reference_t, iter_common_reference_t, indirect_result_t, projected, incrementable_traits, indirectly_readable_traits") {
    static_assert(is_same_v<iter_value_t<At>, int> && is_same_v<iter_reference_t<At>, int &> && is_same_v<iter_difference_t<At>, ptrdiff_t> && is_same_v<iter_rvalue_reference_t<At>, int &&> &&
                  is_same_v<iter_common_reference_t<At>, int &> && is_same_v<indirect_result_t<negate<>, At>, int> && is_same_v<projected<At, negate<>>::value_type, int> &&
                  is_same_v<incrementable_traits<int *>::difference_type, ptrdiff_t> && is_same_v<indirectly_readable_traits<int *>::value_type, int>);
    return whole(1);
}
CHECK("iterator") {
    struct Old : iterator<input_iterator_tag, int> {};
    return is_same_v<Old::value_type, int> && whole(1);
}
CHECK("ranges::iter_move, ranges::iter_swap") {
    vector<string> a = {str("a text too long to be stored in place"), "b"};
    ranges::iter_swap(a.begin(), a.begin() + 1);
    string moved = ranges::iter_move(a.begin() + 1);
    return a[0] == "b" && moved.size() == 37 && a[1].empty();
}
CHECK("const_iterator, const_sentinel, basic_const_iterator, make_const_iterator, make_const_sentinel, iter_const_reference_t") {
    Ints a = {1, 2, (int)whole(3)};
    auto fixed = make_const_iterator(a.begin());
    static_assert(is_same_v<decltype(*fixed), const int &> && is_same_v<const_iterator<int *>, const int *> || is_same_v<const_iterator<int *>, basic_const_iterator<int *>>);
    static_assert(is_same_v<iter_const_reference_t<At>, const int &> && is_same_v<const_sentinel<At>, const_iterator<At>>);
    return *fixed == 1 && fixed[2] == 3 && make_const_sentinel(a.end()) - fixed == 3 && basic_const_iterator(a.begin()) == a.begin();
}
