#include <threads.h>

static mtx_t lock;
static cnd_t ready;
static tss_t slot;
static once_flag once = ONCE_FLAG_INIT;
static int total, calls;
static void initialize(void) { calls++; }
static int add(void *amount) {
    if (mtx_lock(&lock) != thrd_success) return 1;
    total += *(int *)amount;
    cnd_signal(&ready);
    mtx_unlock(&lock);
    thrd_exit(7);
}
CHECK("thrd_t, thrd_create, thrd_join, thrd_exit, thrd_start_t, thrd_success, thrd_nomem, thrd_timedout, thrd_busy, thrd_error") {
    int amount = 3, result = 0;
    thrd_t thread;
    thrd_start_t start = add;
    int codes[] = {thrd_nomem, thrd_timedout, thrd_busy, thrd_error};
    for (int i = 0; i < 4; i++)
        if (codes[i] == thrd_success) return 0;
    mtx_init(&lock, mtx_plain);
    cnd_init(&ready);
    return thrd_create(&thread, start, &amount) == thrd_success && thrd_join(thread, &result) == thrd_success && result == 7 && total == 3;
}
CHECK("thrd_detach") {
    int amount = 0;
    thrd_t thread;
    mtx_init(&lock, mtx_plain);
    cnd_init(&ready);
    return thrd_create(&thread, add, &amount) == thrd_success && thrd_detach(thread) == thrd_success;
}
CHECK("thrd_current, thrd_equal") { return thrd_equal(thrd_current(), thrd_current()); }
CHECK("thrd_sleep") { return !thrd_sleep(&(struct timespec){.tv_nsec = 1000000}, 0); }
CHECK("thrd_yield") {
    thrd_yield();
    return 1;
}
CHECK("mtx_t, mtx_init, mtx_lock, mtx_trylock, mtx_unlock, mtx_destroy, mtx_plain, mtx_recursive") {
    mtx_t mutex;
    int works = mtx_init(&mutex, mtx_plain | mtx_recursive) == thrd_success && mtx_lock(&mutex) == thrd_success &&
                mtx_trylock(&mutex) == thrd_success && mtx_unlock(&mutex) == thrd_success && mtx_unlock(&mutex) == thrd_success;
    mtx_destroy(&mutex);
    return works;
}
CHECK("mtx_timedlock, mtx_timed") {
    mtx_t mutex;
    struct timespec limit;
    timespec_get(&limit, TIME_UTC);
    return mtx_init(&mutex, mtx_timed) == thrd_success && mtx_timedlock(&mutex, &limit) == thrd_success;
}
CHECK("cnd_t, cnd_init, cnd_signal, cnd_broadcast, cnd_wait, cnd_destroy") {
    int amount = 4;
    thrd_t thread;
    total = 0;
    if (mtx_init(&lock, mtx_plain) || cnd_init(&ready) || cnd_broadcast(&ready) || mtx_lock(&lock)) return 0;
    if (thrd_create(&thread, add, &amount)) return 0;
    while (!total) cnd_wait(&ready, &lock);
    mtx_unlock(&lock);
    thrd_join(thread, 0);
    cnd_destroy(&ready);
    return total == 4;
}
CHECK("cnd_timedwait") {
    struct timespec limit = {0};
    return !mtx_init(&lock, mtx_plain) && !cnd_init(&ready) && !mtx_lock(&lock) && cnd_timedwait(&ready, &lock, &limit) == thrd_timedout;
}
CHECK("once_flag, ONCE_FLAG_INIT, call_once") {
    call_once(&once, initialize);
    call_once(&once, initialize);
    return calls == 1;
}
CHECK("tss_t, tss_dtor_t, tss_create, tss_set, tss_get, tss_delete, TSS_DTOR_ITERATIONS") {
    int value = 1;
    tss_dtor_t destroy = 0;
    if (tss_create(&slot, destroy) || tss_get(slot) || tss_set(slot, &value) || tss_get(slot) != &value) return 0;
    tss_delete(slot);
    return TSS_DTOR_ITERATIONS > 0;
}
CHECK("thread_local") {
    static thread_local int value = 3;
    return value++ == 3 && value == 4;
}
