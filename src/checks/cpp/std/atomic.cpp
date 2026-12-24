#include <atomic>
using namespace std;

CHECK("atomic, atomic_int, atomic_bool") {
    atomic<int> a = (int)whole(5);
    atomic_int b(1);
    atomic_bool c(false);
    a++, a += 4, a -= 2, a |= 1, a &= ~2;
    int seen = 9;
    bool swapped = a.compare_exchange_strong(seen, 20);
    c = true;
    return swapped && a == 20 && a.exchange(3) == 20 && a.load() == 3 && b.fetch_add(2) == 1 && b == 3 && c && a.is_lock_free();
}
CHECK("atomic: floating point, pointers and structures") {
    struct Pair { int x, y; };
    int list[3];
    atomic<double> a = num(1.5);
    atomic<int *> b = list;
    atomic<Pair> c(Pair{1, 2});
    a.fetch_add(2), b += 2, c.store({3, 4});
    return a == 3.5 && b == list + 2 && c.load().y == 4;
}
CHECK("atomic_load, atomic_store, atomic_exchange, atomic_compare_exchange_strong, atomic_compare_exchange_weak, atomic_is_lock_free, atomic_init") {
    atomic<int> a;
    int seen = 1, other = 9;
    atomic_init(&a, 1), atomic_store(&a, (int)whole(1)), atomic_store_explicit(&a, 1, memory_order_release);
    bool right = atomic_load(&a) == 1 && atomic_load_explicit(&a, memory_order_acquire) == 1 && atomic_compare_exchange_strong(&a, &seen, 5) && !atomic_compare_exchange_weak(&a, &other, 6) && other == 5;
    atomic_compare_exchange_strong_explicit(&a, &other, 7, memory_order_seq_cst, memory_order_relaxed), other = 0;
    atomic_compare_exchange_weak_explicit(&a, &other, 8, memory_order_seq_cst, memory_order_relaxed);
    return right && other == 7 && atomic_exchange(&a, 2) == 7 && atomic_exchange_explicit(&a, 3, memory_order_acq_rel) == 2 && atomic_is_lock_free(&a);
}
CHECK("atomic_fetch_add, atomic_fetch_sub, atomic_fetch_and, atomic_fetch_or, atomic_fetch_xor") {
    atomic<int> a = (int)whole(1);
    atomic_fetch_add(&a, 6), atomic_fetch_add_explicit(&a, 1, memory_order_relaxed), atomic_fetch_sub(&a, 1), atomic_fetch_sub_explicit(&a, 1, memory_order_relaxed);
    bool six = a == 6;
    atomic_fetch_and(&a, 4), atomic_fetch_and_explicit(&a, 4, memory_order_relaxed), atomic_fetch_or(&a, 1), atomic_fetch_or_explicit(&a, 8, memory_order_relaxed);
    atomic_fetch_xor(&a, 1), atomic_fetch_xor_explicit(&a, 2, memory_order_relaxed);
    return six && a == 14;
}
CHECK("atomic_wait, atomic_notify_one, atomic_notify_all") {
    atomic<int> a = (int)whole(1);
    a.wait(0), atomic_wait(&a, 0), atomic_wait_explicit(&a, 0, memory_order_acquire), a.notify_one(), atomic_notify_one(&a), atomic_notify_all(&a);
    return a == 1;
}
CHECK("atomic_flag, atomic_flag_test, atomic_flag_test_and_set, atomic_flag_clear, atomic_flag_wait, atomic_flag_notify_one, atomic_flag_notify_all") {
    atomic_flag a;
    bool before = a.test_and_set(), after = atomic_flag_test_and_set(&a), again = atomic_flag_test_and_set_explicit(&a, memory_order_acquire);
    a.wait(false), atomic_flag_wait(&a, false), atomic_flag_wait_explicit(&a, false, memory_order_acquire), atomic_flag_notify_one(&a), atomic_flag_notify_all(&a);
    bool set = atomic_flag_test(&a) && atomic_flag_test_explicit(&a, memory_order_acquire);
    atomic_flag_clear(&a), atomic_flag_clear_explicit(&a, memory_order_release);
    return !before && after && again && set && !a.test() && whole(1);
}
CHECK("atomic_ref") {
    alignas(atomic_ref<int>::required_alignment) int x = whole(1);
    atomic_ref<int> a(x);
    a += 4, a.fetch_sub(1);
    return x == 4 && a.load() == 4;
}
CHECK("memory_order, atomic_thread_fence, atomic_signal_fence, kill_dependency") {
    atomic<int> a = 0;
    a.store(whole(1), memory_order_relaxed), atomic_thread_fence(memory_order_seq_cst), atomic_signal_fence(memory_order_acq_rel);
    memory_order order = memory_order_acquire;
    return kill_dependency(a.load(order)) == 1 && a.load(memory_order_consume) == 1 && memory_order_release != order;
}
template <class... T> static bool all_work() {
    return ([] { T a(typename T::value_type(1)); return a.load() == typename T::value_type(1); }() && ...);
}
CHECK("atomic_char, atomic_schar, atomic_uchar, atomic_short, atomic_ushort, atomic_uint, atomic_long, atomic_ulong, atomic_llong, atomic_ullong, atomic_char8_t, atomic_char16_t, atomic_char32_t, atomic_wchar_t") {
    return all_work<atomic_char, atomic_schar, atomic_uchar, atomic_short, atomic_ushort, atomic_uint, atomic_long, atomic_ulong, atomic_llong, atomic_ullong, atomic_char8_t, atomic_char16_t, atomic_char32_t, atomic_wchar_t>();
}
CHECK("atomic_int8_t, atomic_uint8_t, atomic_int16_t, atomic_uint16_t, atomic_int32_t, atomic_uint32_t, atomic_int64_t, atomic_uint64_t, atomic_intptr_t, atomic_uintptr_t, atomic_size_t, atomic_ptrdiff_t, atomic_intmax_t, atomic_uintmax_t") {
    return all_work<atomic_int8_t, atomic_uint8_t, atomic_int16_t, atomic_uint16_t, atomic_int32_t, atomic_uint32_t, atomic_int64_t, atomic_uint64_t, atomic_intptr_t, atomic_uintptr_t, atomic_size_t, atomic_ptrdiff_t, atomic_intmax_t, atomic_uintmax_t>();
}
CHECK("atomic_int_least8_t, atomic_uint_least8_t, atomic_int_least16_t, atomic_uint_least16_t, atomic_int_least32_t, atomic_uint_least32_t, atomic_int_least64_t, atomic_uint_least64_t") {
    return all_work<atomic_int_least8_t, atomic_uint_least8_t, atomic_int_least16_t, atomic_uint_least16_t, atomic_int_least32_t, atomic_uint_least32_t, atomic_int_least64_t, atomic_uint_least64_t>();
}
CHECK("atomic_int_fast8_t, atomic_uint_fast8_t, atomic_int_fast16_t, atomic_uint_fast16_t, atomic_int_fast32_t, atomic_uint_fast32_t, atomic_int_fast64_t, atomic_uint_fast64_t, atomic_signed_lock_free, atomic_unsigned_lock_free") {
    return all_work<atomic_int_fast8_t, atomic_uint_fast8_t, atomic_int_fast16_t, atomic_uint_fast16_t, atomic_int_fast32_t, atomic_uint_fast32_t, atomic_int_fast64_t, atomic_uint_fast64_t, atomic_signed_lock_free, atomic_unsigned_lock_free>();
}
