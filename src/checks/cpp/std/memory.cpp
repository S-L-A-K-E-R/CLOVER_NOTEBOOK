#include <memory>
#include <string>
#include <vector>
using namespace std;

struct Alive {
    static inline int count = 0;
    int value;
    Alive(int value = 7) : value(value) { count++; }
    Alive(const Alive &other) : value(other.value) { count++; }
    virtual ~Alive() { count--; }
};
struct Child : Alive, enable_shared_from_this<Child> {
    Child() : Alive((int)whole(9)) {}
};

CHECK("unique_ptr, make_unique, make_unique_for_overwrite, default_delete") {
    {
        unique_ptr<Alive> a = make_unique<Alive>(whole(3)), b = std::move(a);
        auto many = make_unique<Alive[]>(4);
        auto raw = make_unique_for_overwrite<int[]>(3);
        raw[2] = 5;
        static_assert(is_same_v<decltype(b)::deleter_type, default_delete<Alive>>);
        if (a || b->value != 3 || Alive::count != 5 || raw[2] != 5) return 0;
        delete b.release(), b.reset(new Alive(1));
        if (Alive::count != 5) return 0;
    }
    return Alive::count == 0;
}
CHECK("unique_ptr: a deleter of your own") {
    int freed = 0;
    { auto close = [&](int *p) { freed = *p, delete p; }; unique_ptr<int, decltype(close)> a(new int((int)whole(6)), close); }
    return freed == 6;
}
CHECK("shared_ptr, make_shared, make_shared_for_overwrite, allocate_shared, allocate_shared_for_overwrite") {
    {
        shared_ptr<Alive> a = make_shared<Alive>(whole(3)), b = a, c = allocate_shared<Alive>(allocator<Alive>(), 4);
        shared_ptr<int> part(a, &a->value);
        auto raw = make_shared_for_overwrite<int[]>(3), other = allocate_shared_for_overwrite<int[]>(allocator<int>(), 2);
        raw[1] = other[1] = 2;
        if (a.use_count() != 3 || *part != 3 || Alive::count != 2 || c->value != 4 || a != b) return 0;
        a.reset(), b = nullptr;
        if (Alive::count != 2) return 0;
    }
    return Alive::count == 0;
}
CHECK("weak_ptr, bad_weak_ptr, owner_less") {
    weak_ptr<int> weak;
    shared_ptr<int> kept = make_shared<int>(1);
    { auto a = make_shared<int>(whole(5)); weak = a; if (*weak.lock() != 5 || weak.expired()) return 0; }
    owner_less<> order;
    try { shared_ptr<int> b(weak); } catch (const bad_weak_ptr &) { return weak.expired() && !weak.lock() && !order(kept, kept); }
    return 0;
}
CHECK("static_pointer_cast, dynamic_pointer_cast, const_pointer_cast, reinterpret_pointer_cast, enable_shared_from_this, get_deleter") {
    shared_ptr<Alive> a = make_shared<Child>();
    auto child = static_pointer_cast<Child>(a), found = dynamic_pointer_cast<Child>(a);
    shared_ptr<const int> fixed = make_shared<int>(3);
    *const_pointer_cast<int>(fixed) = 4;
    auto close = [](int *p) { delete p; };
    shared_ptr<int> own(new int(1), close);
    return found->shared_from_this() == a && child->value == 9 && *fixed == 4 && get_deleter<decltype(close)>(own) && reinterpret_pointer_cast<unsigned>(own) &&
           !dynamic_pointer_cast<Child>(make_shared<Alive>());
}
CHECK("out_ptr, inout_ptr, out_ptr_t, inout_ptr_t") {
    auto make = [](int **result) { *result = new int((int)whole(8)); };
    auto change = [](int **result) { delete *result, *result = new int(9); };
    unique_ptr<int> a;
    make(out_ptr(a));
    bool made = *a == 8;
    change(inout_ptr(a));
    static_assert(is_same_v<decltype(out_ptr(a)), out_ptr_t<unique_ptr<int>, int *>> && is_same_v<decltype(inout_ptr(a)), inout_ptr_t<unique_ptr<int>, int *>>);
    return made && *a == 9;
}
CHECK("allocator, allocator_traits, allocation_result") {
    allocator<string> room;
    using Traits = allocator_traits<decltype(room)>;
    allocation_result<string *> found = room.allocate_at_least(2);
    Traits::construct(room, found.ptr, 5, 'x');
    bool made = *found.ptr == "xxxxx" && found.count >= 2 && Traits::max_size(room) > 1000;
    Traits::destroy(room, found.ptr), room.deallocate(found.ptr, found.count);
    return made;
}
CHECK("uses_allocator, uses_allocator_v, allocator_arg, allocator_arg_t, uses_allocator_construction_args, make_obj_using_allocator, uninitialized_construct_using_allocator") {
    allocator<char> room;
    static_assert(uses_allocator<string, allocator<char>>::value && uses_allocator_v<string, allocator<char>> && !uses_allocator_v<int, allocator<char>> && is_same_v<decltype(allocator_arg), const allocator_arg_t>);
    string a = make_obj_using_allocator<string>(room, 3, 'a');
    auto parts = uses_allocator_construction_args<string>(room, "x");
    alignas(string) byte place[sizeof(string)];
    string *b = uninitialized_construct_using_allocator((string *)place, room, "b");
    bool made = *b == "b" && tuple_size_v<decltype(parts)> == 2;
    destroy_at(b);
    return made && a == "aaa";
}
CHECK("uninitialized_copy, uninitialized_copy_n, uninitialized_move, uninitialized_move_n, uninitialized_fill, uninitialized_fill_n, destroy, destroy_n, destroy_at, construct_at") {
    alignas(string) byte place[8 * sizeof(string)];
    string *a = (string *)place, from[] = {"one", "two"};
    uninitialized_copy(from, from + 2, a), uninitialized_copy_n(from, 1, a + 2), uninitialized_fill(a + 3, a + 4, "f"), uninitialized_fill_n(a + 4, 1, "g");
    uninitialized_move(from, from + 1, a + 5), uninitialized_move_n(from + 1, 1, a + 6), construct_at(a + 7, 2, 'z');
    bool made = a[1] == "two" && a[2] == "one" && a[3] == "f" && a[4] == "g" && a[5] == "one" && a[6] == "two" && a[7] == "zz";
    destroy(a, a + 4), destroy_n(a + 4, 3), destroy_at(a + 7);
    return made;
}
CHECK("uninitialized_default_construct, uninitialized_default_construct_n, uninitialized_value_construct, uninitialized_value_construct_n") {
    alignas(Alive) byte place[4 * sizeof(Alive)];
    Alive *a = (Alive *)place;
    uninitialized_default_construct(a, a + 1), uninitialized_default_construct_n(a + 1, 1), uninitialized_value_construct(a + 2, a + 3), uninitialized_value_construct_n(a + 3, 1);
    bool made = Alive::count == 4 && a[3].value == 7;
    destroy(a, a + 4);
    return made && Alive::count == 0;
}
CHECK("ranges::uninitialized_copy, ranges::uninitialized_copy_n, ranges::uninitialized_move, ranges::uninitialized_move_n, ranges::uninitialized_fill, ranges::uninitialized_fill_n, ranges::construct_at, ranges::destroy, ranges::destroy_n, ranges::destroy_at") {
    namespace r = ranges;
    alignas(string) byte place[8 * sizeof(string)];
    string *a = (string *)place, from[] = {"one", "two"};
    static_assert(is_same_v<r::uninitialized_copy_result<int *, int *>, r::uninitialized_move_result<int *, int *>> && is_same_v<r::uninitialized_copy_n_result<int *, int *>, r::uninitialized_move_n_result<int *, int *>>);
    r::uninitialized_copy(from, from + 2, a, a + 2), r::uninitialized_copy_n(from, 1, a + 2, a + 3), r::uninitialized_fill(a + 3, a + 4, "f"), r::uninitialized_fill_n(a + 4, 1, "g");
    r::uninitialized_move(from, from + 1, a + 5, a + 6), r::uninitialized_move_n(from + 1, 1, a + 6, a + 7), r::construct_at(a + 7, 2, 'z');
    bool made = a[1] == "two" && a[2] == "one" && a[3] == "f" && a[4] == "g" && a[5] == "one" && a[6] == "two" && a[7] == "zz";
    r::destroy(a, a + 4), r::destroy_n(a + 4, 3), r::destroy_at(a + 7);
    return made;
}
CHECK("ranges::uninitialized_default_construct, ranges::uninitialized_default_construct_n, ranges::uninitialized_value_construct, ranges::uninitialized_value_construct_n") {
    namespace r = ranges;
    alignas(Alive) byte place[4 * sizeof(Alive)];
    Alive *a = (Alive *)place;
    r::uninitialized_default_construct(a, a + 1), r::uninitialized_default_construct_n(a + 1, 1), r::uninitialized_value_construct(a + 2, a + 3), r::uninitialized_value_construct_n(a + 3, 1);
    bool made = Alive::count == 4;
    r::destroy(a, a + 4);
    return made && Alive::count == 0;
}
CHECK("addressof, to_address, pointer_traits, align, assume_aligned") {
    alignas(16) char room[64];
    void *place = room + whole(1);
    size_t size = 63;
    int x = 0;
    auto p = make_unique<int>(4);
    return addressof(x) == &x && to_address(p) == p.get() && pointer_traits<int *>::pointer_to(x) == &x && align(16, 8, place, size) == room + 16 && size == 48 && assume_aligned<16>(room) == room;
}
CHECK("is_sufficiently_aligned") {
    // standard: c++26
    alignas(16) int a[4];
    return is_sufficiently_aligned<16>(a) && !is_sufficiently_aligned<16>(a + whole(1));
}
CHECK("atomic_load, atomic_store, atomic_exchange, atomic_compare_exchange_strong, atomic_compare_exchange_weak, atomic_is_lock_free") {
    shared_ptr<int> a = make_shared<int>(1), b = make_shared<int>(2);
    atomic_store(&a, b), atomic_store_explicit(&a, b, memory_order_release);
    bool same_value = atomic_load(&a) == b && atomic_load_explicit(&a, memory_order_acquire) == b;
    auto old = atomic_exchange(&a, make_shared<int>(3));
    old = atomic_exchange_explicit(&a, make_shared<int>(3), memory_order_acq_rel);
    bool changed = atomic_compare_exchange_strong(&a, &b, old);
    auto now = atomic_load(&a);
    changed = !changed && atomic_compare_exchange_weak(&a, &now, old);
    now = a, atomic_compare_exchange_strong_explicit(&a, &now, old, memory_order_seq_cst, memory_order_seq_cst), atomic_compare_exchange_weak_explicit(&a, &now, old, memory_order_seq_cst, memory_order_seq_cst);
    return same_value && changed && *a == 3 && atomic_is_lock_free(&a) >= 0;
}
