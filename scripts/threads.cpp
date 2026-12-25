// Threads for programs in C23 and C++, linked into each of them. The page gives
// a program one thread of the browser, so its threads take turns: one runs until
// it has to wait, for a lock, another thread, input or some time, and then the
// next one goes on. src/runtime/threads.ts keeps where each of them stopped.
// This is C++, but uses nothing of its library, which C programs do not have.
//
// What is not static here must be named __clover_…, because every program is
// linked with this file and may have a variable or a function called count.
//
// The C library is built for a single thread, but its locks, conditions and
// semaphores are complete. All of them wait with one function, which is here.
// What it keeps for "the" thread is exchanged at each turn.
#include <cerrno>
#include <climits>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <pthread.h>
#include <sched.h>
#include <threads.h>
#include <wasi/libc.h>

#define EXPORTED(name) extern "C" __attribute__((export_name(#name)))
#define IMPORTED(name)                                                         \
  extern "C" __attribute__((import_module("clover"), import_name(#name)))

IMPORTED(thread_start) void startInPage(struct Thread *, void *stack, void *local);
IMPORTED(thread_wait) void waitInPage(struct Thread *);
IMPORTED(thread_exit) [[noreturn]] void leaveInPage(struct Thread *);

// The C library's own record of a thread, of which it has exactly one. These
// are the places that matter here, see struct pthread in its pthread_impl.h.
constexpr int recordSize = 104, recordId = 20, recordKeys = 68,
              recordLocks = 72;
extern "C" {
extern char __wasilibc_pthread_self[recordSize];
void *__init_tp(void *);
// Only in a C++ program: the exceptions that are being handled.
__attribute__((weak)) void *__cxa_get_globals();
void __pthread_tsd_run_dtors();
extern size_t __pthread_tsd_size;
int __real_clock_nanosleep(clockid_t, int, const timespec *, timespec *);
int __real_clock_gettime(clockid_t, timespec *);
int __real_pthread_mutex_trylock(pthread_mutex_t *);
int __real_pthread_mutex_unlock(pthread_mutex_t *);
int __real___timedwait(volatile int *, int, clockid_t, const timespec *, int);
}

// What the compiler puts into thread_local variables, from the first variable
// up to this one, which is linked after all others.
thread_local char __clover_last_local __attribute__((aligned(16))) = 1;
extern "C" char *__clover_first_local();
__asm__(".globaltype __tls_base, i32\n"
        ".text\n"
        ".type __clover_first_local,@function\n"
        "__clover_first_local:\n"
        ".functype __clover_first_local () -> (i32)\n"
        "global.get __tls_base\n"
        "end_function\n");

struct Destructor {
  void (*run)(void *);
  void *object;
  Destructor *next;
};

struct Thread {
  Thread *next = nullptr; // all threads that are not finished, in a ring
  enum { ready, waiting, finished } state = ready;
  unsigned turn = 0; // the lowest one that is ready goes on
  volatile int *address = nullptr;
  double until = 0; // in milliseconds, 0 for no limit
  bool timedOut = false, detached = false, started = false;
  void *(*function)(void *) = nullptr;
  void *argument = nullptr, *result = nullptr;
  char *stack = nullptr, *local = nullptr;
  Destructor *destructors = nullptr;
  // What is exchanged at each turn.
  char record[recordSize] = {};
  int error = 0;
  char exceptions[2 * sizeof(void *)] = {};
};

constinit static Thread mainThread;
static Thread *current = &mainThread;
static Thread *leftover; // its stack may still be in use for a moment
static unsigned turns, threads = 1, ids = 1;
static char freshRecord[recordSize];
static char *freshLocals;
static size_t localSize;
static const char stackEnd[16] = "end of a stack.";

static void say(const char *text) {
  std::fflush(nullptr);
  std::fputs(text, stderr);
}

static double now(clockid_t clock = CLOCK_MONOTONIC) {
  timespec time;
  __real_clock_gettime(clock, &time);
  return time.tv_sec * 1e3 + time.tv_nsec / 1e6;
}

static double deadline(clockid_t clock, const timespec *time, bool absolute) {
  if (!time) return 0;
  double wait = time->tv_sec * 1e3 + time->tv_nsec / 1e6;
  if (absolute) wait -= now(clock);
  return now() + (wait > 0 ? wait : 0);
}

static void makeReady(Thread *thread) {
  thread->state = Thread::ready;
  thread->turn = ++turns;
}

static void checkStack(Thread *thread) {
  if (!thread->stack || !std::memcmp(thread->stack, stackEnd, sizeof stackEnd))
    return;
  say("A thread used more stack than it has. Put large arrays on "
      "the heap or make the recursion less deep.\n");
  std::abort();
}

extern "C" int __clover_spins;
extern "C" void __clover_stuck();

// Set with the first other thread. So a program without threads does not need
// the functions of the page, and runs outside of Clover Notebook as well.
// Volatile, because the compiler would otherwise call the only one directly.
static void (*volatile waitForTurn)(Thread *);

// Lets others go on until this thread is ready and has its turn.
static void takeTurns() {
  __clover_spins = 0;
  checkStack(current);
  if (!waitForTurn) __clover_stuck();
  waitForTurn(current);
}

static void setCurrent(Thread *thread) {
  if (thread == current) return;
  static char none[sizeof current->exceptions];
  void *exceptions = __cxa_get_globals ? __cxa_get_globals() : none;
  std::memcpy(current->record, __wasilibc_pthread_self, recordSize);
  std::memcpy(current->exceptions, exceptions, sizeof current->exceptions);
  current->error = errno;
  current = thread;
  std::memcpy(__wasilibc_pthread_self, current->record, recordSize);
  std::memcpy(exceptions, current->exceptions, sizeof current->exceptions);
  errno = current->error;
}

static void release(Thread *thread) {
  std::free(thread->stack);
  std::free(thread->local);
  std::free(thread);
}

// Chooses who goes on. Returns a thread, or how long to wait for one as
// -1 - milliseconds, or -infinity when nothing here can end the waiting.
// A browser that can't leave a thread in the middle names the one that asks,
// which can only go on itself or start another one.
EXPORTED(clover_thread_next) double __clover_next(Thread *asking) {
  Thread *chosen = nullptr, *timed;
  double time = 0, rest = __builtin_huge_val();
  do {
    timed = nullptr;
    Thread *thread = current;
    do {
      if (thread->state != Thread::waiting || !thread->until) continue;
      if (!time) time = now();
      if (thread->until > time)
        rest = __builtin_fmin(rest, thread->until - time);
      else if (!timed || thread->until < timed->until)
        timed = thread;
    } while ((thread = thread->next) != current);
    if (timed) {
      timed->timedOut = true;
      timed->address = nullptr;
      makeReady(timed);
    }
  } while (timed);
  Thread *thread = current;
  do {
    if (thread->state == Thread::ready &&
        (!asking || !thread->started || thread == asking) &&
        (!chosen || int(thread->turn - chosen->turn) < 0))
      chosen = thread;
  } while ((thread = thread->next) != current);
  if (!chosen) return -1 - rest;
  if (current->state == Thread::finished) {
    // Out of the ring. Whoever joins it still needs its result.
    Thread *before = current;
    while (before->next != current) before = before->next;
    before->next = current->next;
    Thread *done = current;
    setCurrent(chosen);
    if (leftover) release(leftover);
    leftover = nullptr;
    if (done->detached && done != &mainThread) leftover = done;
  } else
    setCurrent(chosen);
  chosen->started = true;
  return reinterpret_cast<unsigned long>(chosen);
}

// When nobody can go on: the program is over, or stuck.
EXPORTED(clover_thread_stuck) void __clover_stuck() {
  if (threads == 0) std::exit(0);
  say(threads == 1
          ? "The program waits forever. No other thread is left to wake it.\n"
          : "Every thread waits for another one, so the program can't go on "
            "(deadlock).\n");
  std::abort();
}

// The page waits for something, such as input, and lets others run meanwhile.
EXPORTED(clover_thread_pause) Thread *__clover_pause() {
  current->state = Thread::waiting;
  current->address = nullptr;
  current->until = 0;
  return current;
}
EXPORTED(clover_thread_continue) void __clover_resume(Thread *thread) {
  makeReady(thread);
}
EXPORTED(clover_thread_count) unsigned __clover_count() { return threads; }

static void runDestructors(Thread *thread) {
  while (Destructor *last = thread->destructors) {
    thread->destructors = last->next;
    last->run(last->object);
    std::free(last);
  }
}

int __wasilibc_futex_wake(volatile int *address, int count, unsigned) {
  int woken = 0;
  while (count < 0 || woken < count) {
    // Those that wait the longest are first.
    Thread *first = nullptr, *thread = current;
    do {
      if (thread->state == Thread::waiting && thread->address == address &&
          (!first || int(thread->turn - first->turn) < 0))
        first = thread;
    } while ((thread = thread->next) != current);
    if (!first) break;
    first->address = nullptr;
    makeReady(first);
    ++woken;
  }
  return woken;
}

static bool waitFor(volatile int *address, double until) {
  current->state = Thread::waiting;
  current->turn = ++turns;
  current->address = address;
  current->until = until;
  current->timedOut = false;
  takeTurns();
  return !current->timedOut;
}

int __wasilibc_futex_wait(volatile int *address, int value, clockid_t clock,
                          const timespec *time, unsigned flags) {
  if (*address != value) return -EWOULDBLOCK;
  const bool absolute = flags & __WASILIBC_FUTEX_TIMESPEC_ABSOLUTE;
  if (threads == 1) {
    if (!time) __clover_stuck();
    __real_clock_nanosleep(clock, absolute ? TIMER_ABSTIME : 0, time, nullptr);
    return -ETIMEDOUT;
  }
  return waitFor(address, deadline(clock, time, absolute)) ? 0 : -ETIMEDOUT;
}

static void yield() {
  makeReady(current);
  takeTurns();
}

extern "C" {
int __clover_spins;

// A program can wait for another thread by reading an atomic variable again and
// again. The other one must get its turn, see scripts/cpp-sysroot.mjs.
void __clover_spin() {
  __clover_spins = 0;
  if (threads > 1) yield();
}

int sched_yield() {
  if (threads > 1) yield();
  return 0;
}

int __wrap_clock_nanosleep(clockid_t clock, int flags, const timespec *time,
                           timespec *rest) {
  if (threads == 1 || time->tv_nsec < 0 || time->tv_nsec >= 1000000000)
    return __real_clock_nanosleep(clock, flags, time, rest);
  waitFor(nullptr, deadline(clock, time, flags & TIMER_ABSTIME));
  return 0;
}

int thrd_sleep(const timespec *time, timespec *rest) {
  return __wrap_clock_nanosleep(CLOCK_REALTIME, 0, time, rest) ? -2 : 0;
}

// Loops can also wait with a lock, or until a time.
static void countSpin(int most) {
  if (++__clover_spins > most) __clover_spin();
}
int __wrap_pthread_mutex_trylock(pthread_mutex_t *mutex) {
  const int result = __real_pthread_mutex_trylock(mutex);
  if (result == EBUSY) countSpin(100);
  return result;
}
int __wrap_pthread_mutex_unlock(pthread_mutex_t *mutex) {
  const int result = __real_pthread_mutex_unlock(mutex);
  countSpin(1000);
  return result;
}
int __wrap_clock_gettime(clockid_t clock, timespec *time) {
  countSpin(100);
  return __real_clock_gettime(clock, time);
}

// The C library does not wait at all until a time that has passed. In a loop
// that asks with no patience, such as wait_for(0s), others need a turn too.
int __wrap___timedwait(volatile int *address, int value, clockid_t clock,
                       const timespec *time, int shared) {
  const unsigned before = turns;
  const int result = __real___timedwait(address, value, clock, time, shared);
  if (result == ETIMEDOUT && turns == before) sched_yield();
  return result;
}
int __wrap___timedwait_cp(volatile int *address, int value, clockid_t clock,
                          const timespec *time, int shared) {
  return __wrap___timedwait(address, value, clock, time, shared);
}

pthread_t pthread_self() { return reinterpret_cast<pthread_t>(current); }
thrd_t thrd_current() { return reinterpret_cast<thrd_t>(current); }

int pthread_create(pthread_t *handle, const pthread_attr_t *attributes,
                   void *(*function)(void *), void *argument) {
  // Generous for a few threads, and small enough for a thousand of them.
  size_t size = threads < 16 ? 1 << 20 : threads < 128 ? 1 << 18 : 1 << 16;
  int detached = PTHREAD_CREATE_JOINABLE;
  if (attributes) {
    size_t wanted = 0;
    pthread_attr_getstacksize(attributes, &wanted);
    if (wanted > size) size = (wanted + 15) & ~size_t(15);
    pthread_attr_getdetachstate(attributes, &detached);
  }
  Thread *thread = static_cast<Thread *>(std::malloc(sizeof(Thread)));
  if (!thread) return EAGAIN;
  static const Thread fresh;
  std::memcpy(static_cast<void *>(thread), &fresh, sizeof fresh);
  thread->stack = static_cast<char *>(std::aligned_alloc(16, size));
  thread->local =
      static_cast<char *>(std::aligned_alloc(64, (localSize + 63) & ~63u));
  void *keys = std::calloc(1, __pthread_tsd_size);
  if (!thread->stack || (localSize && !thread->local) || !keys) {
    std::free(keys);
    release(thread);
    return EAGAIN;
  }
  std::memcpy(thread->stack, stackEnd, sizeof stackEnd);
  std::memcpy(thread->local, freshLocals, localSize);
  std::memcpy(thread->record, freshRecord, recordSize);
  const int id = ++ids;
  std::memcpy(thread->record + recordId, &id, sizeof id);
  std::memcpy(thread->record + recordKeys, &keys, sizeof keys);
  thread->function = function;
  thread->argument = argument;
  thread->detached = detached == PTHREAD_CREATE_DETACHED;
  thread->next = current->next;
  current->next = thread;
  ++threads;
  makeReady(thread);
  *handle = reinterpret_cast<pthread_t>(thread);
  waitForTurn = waitInPage;
  startInPage(thread, thread->stack + size, thread->local);
  return 0;
}

static void finish(void *result) {
  current->result = result;
  runDestructors(current);
  __pthread_tsd_run_dtors();
  if (current != &mainThread) {
    void *keys;
    std::memcpy(&keys, __wasilibc_pthread_self + recordKeys, sizeof keys);
    std::free(keys);
  }
  checkStack(current);
  current->state = Thread::finished;
  --threads;
  __wasilibc_futex_wake(reinterpret_cast<volatile int *>(&current->state), -1,
                        0);
}

_Noreturn void pthread_exit(void *result) {
  finish(result);
  leaveInPage(current);
}

int pthread_join(pthread_t handle, void **result) {
  Thread *thread = reinterpret_cast<Thread *>(handle);
  if (thread == current) return EDEADLK;
  if (thread->detached) return EINVAL;
  while (thread->state != Thread::finished)
    waitFor(reinterpret_cast<volatile int *>(&thread->state), 0);
  if (result) *result = thread->result;
  if (thread != &mainThread) release(thread);
  return 0;
}

int pthread_detach(pthread_t handle) {
  Thread *thread = reinterpret_cast<Thread *>(handle);
  if (thread->detached) return EINVAL;
  thread->detached = true;
  if (thread->state == Thread::finished && thread != &mainThread)
    release(thread);
  return 0;
}
int thrd_join(thrd_t handle, int *result) {
  void *value;
  if (pthread_join(handle, &value)) return thrd_error;
  if (result) *result = reinterpret_cast<int>(value);
  return thrd_success;
}
int thrd_detach(thrd_t handle) {
  return pthread_detach(handle) ? thrd_error : thrd_success;
}

// thrd_start_t returns an int, and WebAssembly calls a function only as what it
// is.
struct Start {
  thrd_start_t function;
  void *argument;
};
static void *startInC(void *argument) {
  const Start start = *static_cast<Start *>(argument);
  std::free(argument);
  return reinterpret_cast<void *>(start.function(start.argument));
}
int thrd_create(thrd_t *handle, thrd_start_t function, void *argument) {
  auto *start = static_cast<Start *>(std::malloc(sizeof(Start)));
  if (!start) return thrd_nomem;
  *start = {function, argument};
  if (!pthread_create(reinterpret_cast<pthread_t *>(handle), nullptr, startInC,
                      start))
    return thrd_success;
  std::free(start);
  return thrd_nomem;
}
_Noreturn void thrd_exit(int result) {
  pthread_exit(reinterpret_cast<void *>(result));
}

// What else <threads.h> declares and the C library lacks.
static int asInC(int error) {
  return error == 0           ? thrd_success
         : error == ETIMEDOUT ? thrd_timedout
                              : thrd_error;
}
int mtx_unlock(mtx_t *lock) {
  return asInC(pthread_mutex_unlock(reinterpret_cast<pthread_mutex_t *>(lock)));
}
static pthread_cond_t *condition(cnd_t *pointer) {
  static_assert(sizeof(cnd_t) == sizeof(pthread_cond_t));
  return reinterpret_cast<pthread_cond_t *>(pointer);
}
int cnd_init(cnd_t *cond) {
  return asInC(pthread_cond_init(condition(cond), nullptr));
}
void cnd_destroy(cnd_t *cond) { pthread_cond_destroy(condition(cond)); }
int cnd_signal(cnd_t *cond) { return asInC(pthread_cond_signal(condition(cond))); }
int cnd_broadcast(cnd_t *cond) {
  return asInC(pthread_cond_broadcast(condition(cond)));
}
int cnd_wait(cnd_t *cond, mtx_t *lock) {
  return cnd_timedwait(cond, lock, nullptr);
}
int cnd_timedwait(cnd_t *cond, mtx_t *lock, const timespec *time) {
  return asInC(pthread_cond_timedwait(
      condition(cond), reinterpret_cast<pthread_mutex_t *>(lock), time));
}
void call_once(once_flag *flag, void (*function)()) {
  pthread_once(flag, function);
}
int tss_create(tss_t *key, tss_dtor_t destructor) {
  return asInC(pthread_key_create(key, destructor));
}
void tss_delete(tss_t key) { pthread_key_delete(key); }
int tss_set(tss_t key, void *value) {
  return asInC(pthread_setspecific(key, value));
}

int __cxa_thread_atexit_impl(void (*run)(void *), void *object, void *) {
  static bool registered = false;
  if (!registered) {
    registered = true;
    std::atexit([] { runDestructors(&mainThread); });
  }
  auto *entry = static_cast<Destructor *>(std::malloc(sizeof(Destructor)));
  if (!entry) return -1;
  *entry = {run, object, current->destructors};
  current->destructors = entry;
  return 0;
}
}

// scripts/cpp-support.cpp has another one, which says what was not caught.
extern "C" __attribute__((weak)) void *__clover_call(void *(*function)(void *),
                                                  void *argument) {
  return function(argument);
}

EXPORTED(clover_thread_run) void __clover_run(Thread *thread) {
  finish(__clover_call(thread->function, thread->argument));
}

// Before anything of the program can change them.
__attribute__((constructor(101))) static void remember() {
  mainThread.next = &mainThread;
  mainThread.started = true;
  __init_tp(__wasilibc_pthread_self);
  // Without threads, the C library leaves out these two: a number, and the list
  // of recursive locks that the thread holds, which ends at itself.
  std::memcpy(__wasilibc_pthread_self + recordId, &ids, sizeof ids);
  void *none = __wasilibc_pthread_self + recordLocks;
  std::memcpy(none, &none, sizeof none);
  std::memcpy(freshRecord, __wasilibc_pthread_self, recordSize);
  localSize = &__clover_last_local + 1 - __clover_first_local();
  freshLocals = static_cast<char *>(std::malloc(localSize));
  std::memcpy(freshLocals, __clover_first_local(), localSize);
}
