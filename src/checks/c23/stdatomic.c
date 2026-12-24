#include <stdatomic.h>

CHECK("atomic_char8_t, ATOMIC_CHAR8_T_LOCK_FREE") {
    atomic_char8_t unit = u8'a';
    atomic_store(&unit, u8'b');
    return atomic_load(&unit) == u8'b' && ATOMIC_CHAR8_T_LOCK_FREE == 2;
}
CHECK("__STDC_VERSION_STDATOMIC_H__") { return __STDC_VERSION_STDATOMIC_H__ >= 202311L; }
