#include <stdatomic.h>
#include <stddef.h>
#include <stdint.h>
#include <wchar.h>
#include <uchar.h>

CHECK("atomic_init") {
    atomic_int value;
    atomic_init(&value, 4);
    return atomic_load(&value) == 4;
}
CHECK("ATOMIC_VAR_INIT") {
    // removed: c23
    atomic_int value = ATOMIC_VAR_INIT(3);
    return atomic_load(&value) == 3;
}
CHECK("atomic_load, atomic_load_explicit") {
    atomic_int value = 7;
    return atomic_load(&value) == 7 && atomic_load_explicit(&value, memory_order_acquire) == 7;
}
CHECK("atomic_store, atomic_store_explicit") {
    atomic_int value = 0;
    atomic_store(&value, 5);
    int first = value;
    atomic_store_explicit(&value, 6, memory_order_release);
    return first == 5 && value == 6;
}
CHECK("atomic_exchange, atomic_exchange_explicit") {
    atomic_int value = 1;
    return atomic_exchange(&value, 2) == 1 && atomic_exchange_explicit(&value, 3, memory_order_acq_rel) == 2 && value == 3;
}
CHECK("atomic_compare_exchange_strong, atomic_compare_exchange_strong_explicit") {
    atomic_int value = 1;
    int expected = 9;
    int refused = !atomic_compare_exchange_strong(&value, &expected, 2) && expected == 1;
    return refused && atomic_compare_exchange_strong(&value, &expected, 2) && (expected = 2) &&
           atomic_compare_exchange_strong_explicit(&value, &expected, 3, memory_order_seq_cst, memory_order_relaxed) &&
           value == 3;
}
CHECK("atomic_compare_exchange_weak, atomic_compare_exchange_weak_explicit") {
    atomic_int value = 1;
    int expected = 1;
    while (!atomic_compare_exchange_weak(&value, &expected, 2)) {}
    expected = 2;
    while (!atomic_compare_exchange_weak_explicit(&value, &expected, 3, memory_order_seq_cst, memory_order_relaxed)) {}
    return value == 3;
}
CHECK("atomic_fetch_add, atomic_fetch_sub, atomic_fetch_or, atomic_fetch_xor, atomic_fetch_and") {
    atomic_int value = 5;
    return atomic_fetch_add(&value, 3) == 5 && atomic_fetch_sub(&value, 2) == 8 && atomic_fetch_or(&value, 8) == 6 &&
           atomic_fetch_xor(&value, 1) == 14 && atomic_fetch_and(&value, 7) == 15 && value == 7;
}
CHECK("atomic_fetch_add_explicit, atomic_fetch_sub_explicit, atomic_fetch_or_explicit, atomic_fetch_xor_explicit, atomic_fetch_and_explicit") {
    atomic_int value = 5;
    memory_order order = memory_order_relaxed;
    return atomic_fetch_add_explicit(&value, 3, order) == 5 && atomic_fetch_sub_explicit(&value, 2, order) == 8 &&
           atomic_fetch_or_explicit(&value, 8, order) == 6 && atomic_fetch_xor_explicit(&value, 1, order) == 14 &&
           atomic_fetch_and_explicit(&value, 7, order) == 15 && value == 7;
}
CHECK("atomic_flag, ATOMIC_FLAG_INIT, atomic_flag_test_and_set, atomic_flag_clear") {
    atomic_flag flag = ATOMIC_FLAG_INIT;
    int first = atomic_flag_test_and_set(&flag), second = atomic_flag_test_and_set(&flag);
    atomic_flag_clear(&flag);
    return !first && second && !atomic_flag_test_and_set(&flag);
}
CHECK("atomic_flag_test_and_set_explicit, atomic_flag_clear_explicit") {
    atomic_flag flag = ATOMIC_FLAG_INIT;
    int first = atomic_flag_test_and_set_explicit(&flag, memory_order_acquire);
    int second = atomic_flag_test_and_set_explicit(&flag, memory_order_acquire);
    atomic_flag_clear_explicit(&flag, memory_order_release);
    return !first && second && !atomic_flag_test_and_set(&flag);
}
#ifdef __cplusplus
using std::kill_dependency;
#endif
CHECK("atomic_thread_fence, atomic_signal_fence, kill_dependency") {
    atomic_thread_fence(memory_order_seq_cst);
    atomic_signal_fence(memory_order_seq_cst);
    return kill_dependency(whole(4)) == 4;
}
CHECK("memory_order, memory_order_relaxed, memory_order_consume, memory_order_acquire, memory_order_release, memory_order_acq_rel, memory_order_seq_cst") {
    memory_order orders[] = {memory_order_relaxed, memory_order_consume, memory_order_acquire,
                             memory_order_release, memory_order_acq_rel, memory_order_seq_cst};
    for (int i = 0; i < 6; i++)
        for (int j = 0; j < i; j++)
            if (orders[i] == orders[j]) return 0;
    return 1;
}
CHECK("atomic_is_lock_free") {
    atomic_int value = 0;
    return atomic_is_lock_free(&value);
}
CHECK("ATOMIC_BOOL_LOCK_FREE, ATOMIC_CHAR_LOCK_FREE, ATOMIC_CHAR16_T_LOCK_FREE, ATOMIC_CHAR32_T_LOCK_FREE, ATOMIC_WCHAR_T_LOCK_FREE, ATOMIC_SHORT_LOCK_FREE, ATOMIC_INT_LOCK_FREE, ATOMIC_LONG_LOCK_FREE, ATOMIC_LLONG_LOCK_FREE, ATOMIC_POINTER_LOCK_FREE") {
    return ATOMIC_BOOL_LOCK_FREE == 2 && ATOMIC_CHAR_LOCK_FREE == 2 && ATOMIC_CHAR16_T_LOCK_FREE == 2 &&
           ATOMIC_CHAR32_T_LOCK_FREE == 2 && ATOMIC_WCHAR_T_LOCK_FREE == 2 && ATOMIC_SHORT_LOCK_FREE == 2 &&
           ATOMIC_INT_LOCK_FREE == 2 && ATOMIC_LONG_LOCK_FREE == 2 && ATOMIC_LLONG_LOCK_FREE == 2 &&
           ATOMIC_POINTER_LOCK_FREE == 2;
}
#define COUNTS(type) ({ type value = 1; atomic_fetch_add(&value, 1); atomic_load(&value) == 2; })
CHECK("atomic_bool") {
    atomic_bool value = 0;
    atomic_store(&value, 5);
    return atomic_load(&value) == 1;
}
CHECK("atomic_char, atomic_schar, atomic_uchar, atomic_short, atomic_ushort") {
    return COUNTS(atomic_char) && COUNTS(atomic_schar) && COUNTS(atomic_uchar) && COUNTS(atomic_short) && COUNTS(atomic_ushort);
}
CHECK("atomic_int, atomic_uint, atomic_long, atomic_ulong, atomic_llong, atomic_ullong") {
    return COUNTS(atomic_int) && COUNTS(atomic_uint) && COUNTS(atomic_long) && COUNTS(atomic_ulong) && COUNTS(atomic_llong) &&
           COUNTS(atomic_ullong);
}
CHECK("atomic_char16_t, atomic_char32_t, atomic_wchar_t") {
    return COUNTS(atomic_char16_t) && COUNTS(atomic_char32_t) && COUNTS(atomic_wchar_t);
}
CHECK("atomic_int_least8_t, atomic_uint_least8_t, atomic_int_least16_t, atomic_uint_least16_t, atomic_int_least32_t, atomic_uint_least32_t, atomic_int_least64_t, atomic_uint_least64_t") {
    return COUNTS(atomic_int_least8_t) && COUNTS(atomic_uint_least8_t) && COUNTS(atomic_int_least16_t) &&
           COUNTS(atomic_uint_least16_t) && COUNTS(atomic_int_least32_t) && COUNTS(atomic_uint_least32_t) &&
           COUNTS(atomic_int_least64_t) && COUNTS(atomic_uint_least64_t);
}
CHECK("atomic_int_fast8_t, atomic_uint_fast8_t, atomic_int_fast16_t, atomic_uint_fast16_t, atomic_int_fast32_t, atomic_uint_fast32_t, atomic_int_fast64_t, atomic_uint_fast64_t") {
    return COUNTS(atomic_int_fast8_t) && COUNTS(atomic_uint_fast8_t) && COUNTS(atomic_int_fast16_t) &&
           COUNTS(atomic_uint_fast16_t) && COUNTS(atomic_int_fast32_t) && COUNTS(atomic_uint_fast32_t) &&
           COUNTS(atomic_int_fast64_t) && COUNTS(atomic_uint_fast64_t);
}
CHECK("atomic_intptr_t, atomic_uintptr_t, atomic_size_t, atomic_ptrdiff_t, atomic_intmax_t, atomic_uintmax_t") {
    return COUNTS(atomic_intptr_t) && COUNTS(atomic_uintptr_t) && COUNTS(atomic_size_t) && COUNTS(atomic_ptrdiff_t) &&
           COUNTS(atomic_intmax_t) && COUNTS(atomic_uintmax_t);
}
