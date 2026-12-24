#include <new>
#include <cstdint>
#include <cstdlib>
#include <type_traits>
using namespace std;

struct Own {
    static inline int made = 0;
    void *operator new(size_t size) { return made++, malloc(size); }
    void operator delete(Own *own, destroying_delete_t) { made += 10, own->~Own(), free(own); }
};
CHECK("bad_alloc") {
    try { ::operator delete(::operator new(whole(3000000000ll))); } catch (const bad_alloc &) { return 1; }
    return 0;
}
CHECK("bad_array_new_length") {
    try { if (whole(1)) throw bad_array_new_length(); } catch (const bad_alloc &) { return 1; }
    return 0;
}
CHECK("nothrow, nothrow_t") {
    int *a = new (nothrow) int(4);
    void *b = ::operator new(whole(3000000000ll), nothrow_t());
    bool made = a && *a == 4 && !b;
    delete a;
    return made;
}
CHECK("align_val_t, launder") {
    void *a = ::operator new(64, align_val_t(64));
    int *b = launder(new (a) int((int)whole(3)));
    bool made = (uintptr_t)a % 64 == 0 && *b == 3;
    ::operator delete(a, align_val_t(64));
    return made;
}
CHECK("destroying_delete, destroying_delete_t") {
    static_assert(is_same_v<decltype(destroying_delete), const destroying_delete_t>);
    delete new Own;
    return Own::made == 11;
}
static int asked;
CHECK("new_handler, set_new_handler, get_new_handler") {
    new_handler before = set_new_handler([] { asked++, set_new_handler(nullptr); });
    bool set = get_new_handler();
    void *a = ::operator new(whole(3000000000ll), nothrow);
    set_new_handler(before);
    return set && !a && asked == 1;
}
CHECK("hardware_destructive_interference_size, hardware_constructive_interference_size") {
    return hardware_destructive_interference_size >= 8 && hardware_constructive_interference_size >= 8 && whole(1);
}
