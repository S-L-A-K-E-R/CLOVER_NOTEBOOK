// Finds mistakes with memory and arithmetic while a program runs. It is linked
// into programs that are run with checks. Clang then asks before every access
// whether the memory may be used ("address sanitizer") and calls a function here
// when a calculation goes wrong ("undefined behavior sanitizer"). Clang brings
// no such functions for WebAssembly, so these are ours.
//
// Memory has a map, the shadow: one byte for every eight. 0 means that all eight
// may be used, 1 to 7 that only the first ones may, and more why none of them.
// src/runtime/checkedBuild.ts tells Clang and the linker where the shadow is:
//   0 the stack · SHADOW the map · PROGRAM variables, then the heap
//
// It works with both C libraries, so it includes no header of theirs.
typedef unsigned char byte;
typedef __SIZE_TYPE__ size;
typedef __UINTPTR_TYPE__ address;

// Not at the end of the stack: for a round number such as 0x400000, Clang would
// combine addresses in another way.
#define STACK_END 0x400000u
#define SHADOW 0x410000u
#define PROGRAM (SHADOW + 0x1800000u)
#define shadowOf(at) ((byte *)(((address)(at) >> 3) + SHADOW))

// The same numbers as in src/runtime/mistakes.ts. Clang uses those from f1 to f8.
enum Reason {
  stackBefore = 0xf1,
  stackAfter = 0xf3,
  afterScope = 0xf8,
  globalEdge = 0xf9,
  heapEdge = 0xfa,
  container = 0xfc,
  freed = 0xfd,
  notMemory = 0xfe,
  allocaLeft = 0xca,
  allocaRight = 0xcb,
  nullPointer = 0x100,
  freedTwice = 0x101,
  notAllocated = 0x102,
  overlapping = 0x103,
};

// Before every block that the program asks for.
typedef struct Block {
  struct Block *previous, *next;
  size length;
  unsigned number;
  void *start; // what the real malloc gave
  enum { alive = 0x416c6976, dead = 0x44656164 } state;
  enum { unknown, reachable, inside } found;
  struct Block *waiting;
} Block;
_Static_assert(sizeof(Block) == 32, "The program's memory must stay aligned");

typedef struct {
  address start;
  size length, withEdge;
  const char *name, *unit;
  size dynamic;
  void *place;
  size indicator;
} Global;

// Everything in one place, because the search for leaks must leave it out.
static struct {
  Block *live, *oldest, *newest;
  size kept;
  unsigned blocks;
  int ready;
  struct {
    Global *list;
    size count;
  } globals[1024];
  unsigned units;
  Block **sorted;
  size count;
} own;

#define IMPORTED(name)                                                         \
  __attribute__((import_module("clover"), import_name(#name)))
// `block`, `length` and `number` describe the nearest block of the heap, and
// `name` the nearest global variable at `block`.
IMPORTED(memory_mistake) _Noreturn void
memoryMistake(int reason, address at, size length, int writes, address block,
              size blockLength, unsigned number, const char *name);
IMPORTED(value_mistake) _Noreturn void valueMistake(int kind, const void *data,
                                                    size a, size b);
IMPORTED(memory_taken) void taken(unsigned number);
IMPORTED(memory_freed) void released(unsigned number);
IMPORTED(memory_leak) void leak(unsigned number, size length, address at);

void *__real_malloc(size);
void __real_free(void *);
void *__real_memcpy(void *, const void *, size);
void *__real_memmove(void *, const void *, size);
void *__real_memset(void *, int, size);
size __real_strlen(const char *);
int __real_vsnprintf(char *, size, const char *, __builtin_va_list);
char *__real_fgets(char *, int, void *file);
size __real_fread(void *, size, size, void *file);
int __real_vfscanf(void *file, const char *format, __builtin_va_list);
extern byte __heap_base;

static size rounded(size length) { return (length + 7) & ~(size)7; }

static void mark(address at, size length, byte reason) {
  if (length >= 8) __real_memset(shadowOf(at), reason, length >> 3);
}
// `at` is a multiple of 8, and so is the end of what `edge` says about.
static void allow(address at, size length, size edge, byte reason) {
  mark(at, length, 0);
  if (length & 7) *shadowOf(at + length) = length & 7;
  mark(at + rounded(length), edge, reason);
}

static address memoryEnd(void) {
  return (address)__builtin_wasm_memory_size(0) << 16;
}

__attribute__((constructor(1))) void __asan_init(void) {
  if (own.ready) return;
  own.ready = 1;
  mark(STACK_END, PROGRAM - STACK_END, notMemory);
}
void __asan_version_mismatch_check_v8(void) {}

// The first byte that may not be used, or 0.
static address firstBad(address at, size length) {
  if (!length) return 0;
  address end = at + length;
  if (end < at || end > memoryEnd()) return at < memoryEnd() ? memoryEnd() : at;
  while (at < end) {
    signed char state = (signed char)*shadowOf(at);
    if (state) {
      if (state < 0 || (at & 7) >= (address)state) return at;
      address limit = (at & ~(address)7) + state;
      if (end > limit) return limit;
      return 0;
    }
    at = (at & ~(address)7) + 8;
  }
  return 0;
}

static Block *blockAt(address at) {
  Block *best = 0;
  size nearest = ~(size)0;
  for (int old = 0; old < 2; old++)
    for (Block *block = old ? own.oldest : own.live; block;
         block = block->next) {
      address start = (address)(block + 1);
      size away = at < start                   ? start - at
                  : at < start + block->length ? 0
                                               : at - start - block->length + 1;
      if (away < nearest) {
        nearest = away;
        best = block;
      }
    }
  return best;
}

static _Noreturn void fail(int reason, address at, size length, int writes) {
  Block *block = reason == heapEdge || reason == freed ||
                         reason == freedTwice || reason == notAllocated
                     ? blockAt(at)
                     : 0;
  if (block)
    memoryMistake(reason, at, length, writes, (address)(block + 1),
                  block->length, block->number, 0);
  Global *nearest = 0;
  if (reason == globalEdge)
    for (unsigned unit = 0; unit < own.units; unit++)
      for (size i = 0; i < own.globals[unit].count; i++) {
        Global *global = &own.globals[unit].list[i];
        if (global->start <= at && (!nearest || global->start > nearest->start))
          nearest = global;
      }
  if (nearest)
    memoryMistake(reason, at, length, writes, nearest->start, nearest->length,
                  0, nearest->name);
  memoryMistake(reason, at, length, writes, 0, 0, 0, 0);
}

static _Noreturn void report(address at, size length, int writes) {
  address bad = firstBad(at, length);
  if (!bad) bad = at;
  // From the top of the memory no byte of the map can be read.
  int reason = notMemory;
  if (at < 1024) reason = nullPointer;
  else if (bad < memoryEnd()) {
    reason = *shadowOf(bad);
    // A few bytes of the eight may be used. The next ones say what follows.
    if (reason < 8) reason = shadowOf(bad)[1];
    if (reason < 8) reason = notMemory;
  }
  fail(reason, bad, length, writes);
}

static void check(address at, size length, int writes) {
  if (!length) return;
  if (at < 1024 || firstBad(at, length)) report(at, length, writes);
}

#define ACCESS(length)                                                         \
  void __asan_report_load##length(address at) { report(at, length, 0); }       \
  void __asan_report_store##length(address at) { report(at, length, 1); }      \
  void __asan_load##length(address at) { check(at, length, 0); }               \
  void __asan_store##length(address at) { check(at, length, 1); }
ACCESS(1)
ACCESS(2)
ACCESS(4)
ACCESS(8)
ACCESS(16)
void __asan_report_load_n(address at, size length) { report(at, length, 0); }
void __asan_report_store_n(address at, size length) { report(at, length, 1); }
void __asan_loadN(address at, size length) { check(at, length, 0); }
void __asan_storeN(address at, size length) { check(at, length, 1); }

// ---- Variables --------------------------------------------------------------

void __asan_register_globals(Global *list, size count) {
  __asan_init();
  if (own.units < sizeof own.globals / sizeof *own.globals) {
    own.globals[own.units].list = list;
    own.globals[own.units++].count = count;
  }
  for (size i = 0; i < count; i++)
    allow(list[i].start, list[i].length,
          list[i].withEdge - rounded(list[i].length), globalEdge);
}
void __asan_unregister_globals(Global *list, size count) {
  (void)list, (void)count;
}
void __asan_before_dynamic_init(const char *unit) { (void)unit; }
void __asan_after_dynamic_init(void) {}

#define FILL(value)                                                            \
  void __asan_set_shadow_##value(address at, size length) {                    \
    __real_memset((void *)at, 0x##value, length);                              \
  }
FILL(00)
FILL(01)
FILL(02)
FILL(03)
FILL(04)
FILL(05)
FILL(06)
FILL(07)
FILL(f1)
FILL(f2)
FILL(f3)
FILL(f5)
FILL(f8)

void __asan_poison_stack_memory(address at, size length) {
  mark(at, rounded(length), afterScope);
}
void __asan_unpoison_stack_memory(address at, size length) {
  allow(at, length, 0, 0);
}
void __asan_alloca_poison(address at, size length) {
  mark(at - 32, 32, allocaLeft);
  size edge = (length + 31) & ~(size)31;
  allow(at, length, edge - rounded(length) + 32, allocaRight);
}
void __asan_allocas_unpoison(address top, address bottom) {
  if (top && top <= bottom) mark(top, bottom - top, 0);
}

// Before longjmp, throw and exit, which leave functions without the cleaning
// that they do at their end.
void __asan_handle_no_return(void) {
  address here = (address)__builtin_frame_address(0) & ~(address)7;
  if (here < STACK_END) return mark(here, STACK_END - here, 0);
  // A thread has its stack on the heap.
  for (Block *block = own.live; block; block = block->next) {
    address start = (address)(block + 1), end = start + block->length;
    if (here >= start && here < end) return allow(here, end - here, 0, 0);
  }
}

// std::vector and others tell which part of their memory is in use.
static void container_(address start, address end, address used) {
  for (address at = start & ~(address)7; at < end; at += 8)
    *shadowOf(at) = at + 8 <= used ? 0
                    : at < used    ? used - at
                                   : container;
}
void __sanitizer_annotate_contiguous_container(const void *start,
                                               const void *end,
                                               const void *before,
                                               const void *after) {
  (void)before;
  if ((address)start & 7) return;
  // What follows the last whole eight bytes may belong to the block's edge.
  address limit = (address)end & ~(address)7, used = (address)after;
  if (used > limit) used = limit;
  container_((address)start, limit, used);
  if (limit != (address)end)
    *shadowOf(limit) = (address)end - limit;
}
void __sanitizer_annotate_double_ended_contiguous_container(
    const void *start, const void *end, const void *oldStart,
    const void *oldEnd, const void *newStart, const void *newEnd) {
  (void)start, (void)end, (void)oldStart, (void)oldEnd, (void)newStart,
      (void)newEnd;
}
// "new Shape[n]" keeps n right before the first element, too close to it for a
// mark of its own in the map.
void __asan_poison_cxx_array_cookie(address at) { (void)at; }
size __asan_load_cxx_array_cookie(size *at) {
  check((address)at, sizeof *at, 0);
  return *at;
}
int __sanitizer_verify_contiguous_container(const void *a, const void *b,
                                            const void *c) {
  (void)a, (void)b, (void)c;
  return 1;
}

// ---- The heap ---------------------------------------------------------------

static void unlink_(Block *block, Block **first, Block **last) {
  if (block->previous) block->previous->next = block->next;
  else *first = block->next;
  if (block->next) block->next->previous = block->previous;
  else if (last) *last = block->previous;
}

// Freed memory stays unused for a while, so that a late access is noticed.
static void forget(size most) {
  while (own.oldest && own.kept > most) {
    Block *block = own.oldest;
    unlink_(block, &own.oldest, &own.newest);
    own.kept -= block->length + sizeof(Block);
    address start = (address)block->start;
    address end = (address)(block + 1) + rounded(block->length) + 16;
    block->state = 0;
    mark(rounded(start), end - rounded(start), 0);
    __real_free(block->start);
  }
}

static void *allocate(size length, size alignment) {
  __asan_init();
  size edge = length / 4 & ~(size)15;
  edge = edge < 16 ? 16 : edge > 2048 ? 2048 : edge;
  size total = sizeof(Block) + alignment + rounded(length) + edge;
  if (length > PROGRAM + 0x10000000u || total < length) return 0;
  void *start = __real_malloc(total);
  if (!start && own.kept) {
    forget(0);
    start = __real_malloc(total);
  }
  if (!start) return 0;
  address at = ((address)start + sizeof(Block) + alignment - 1) &
               ~(address)(alignment - 1);
  Block *block = (Block *)at - 1;
  *block = (Block){.next = own.live,
                   .length = length,
                   .number = ++own.blocks,
                   .start = start,
                   .state = alive};
  if (own.live) own.live->previous = block;
  own.live = block;
  mark((address)start, at - (address)start, heapEdge);
  allow(at, length, (address)start + total - at - rounded(length), heapEdge);
  taken(block->number);
  return (void *)at;
}

void __wrap_free(void *memory) {
  if (!memory) return;
  Block *block = (Block *)memory - 1;
  address at = (address)memory;
  int known = !(at & 7) && at > PROGRAM && at < memoryEnd() &&
              block->length < memoryEnd();
  if (known && block->state == dead) fail(freedTwice, at, 0, 1);
  if (!known || block->state != alive) fail(notAllocated, at, 0, 1);
  unlink_(block, &own.live, 0);
  block->state = dead;
  block->next = 0;
  block->previous = own.newest;
  if (own.newest) own.newest->next = block;
  else own.oldest = block;
  own.newest = block;
  own.kept += block->length + sizeof(Block);
  mark(at, rounded(block->length), freed);
  released(block->number);
  forget(8 << 20);
}
void *__wrap_malloc(size length) {
  void *memory = allocate(length, 16);
  // Memory that was never written should not look like a zero by chance.
  if (memory) __real_memset(memory, 0xbe, length < 4096 ? length : 4096);
  return memory;
}
void *__wrap_calloc(size count, size each) {
  size length;
  if (__builtin_mul_overflow(count, each, &length)) return 0;
  void *memory = allocate(length, 16);
  if (memory) __real_memset(memory, 0, length);
  return memory;
}
void *__wrap_realloc(void *memory, size length) {
  if (!memory) return __wrap_malloc(length);
  Block *block = (Block *)memory - 1;
  address at = (address)memory;
  if ((at & 7) || at <= PROGRAM || at >= memoryEnd())
    fail(notAllocated, at, 0, 1);
  if (block->state == dead) fail(freed, at, 0, 1);
  if (block->state != alive) fail(notAllocated, at, 0, 1);
  if (!length) {
    __wrap_free(memory);
    return 0;
  }
  void *moved = allocate(length, 16);
  if (!moved) return 0;
  size kept = block->length < length ? block->length : length;
  __real_memcpy(moved, memory, kept);
  if (length > kept) {
    size fresh = length - kept;
    __real_memset((byte *)moved + kept, 0xbe, fresh < 4096 ? fresh : 4096);
  }
  __wrap_free(memory);
  return moved;
}
void *__wrap_aligned_alloc(size alignment, size length) {
  if (!alignment || alignment & (alignment - 1)) return 0;
  return allocate(length, alignment < 16 ? 16 : alignment);
}
int __wrap_posix_memalign(void **result, size alignment, size length) {
  if (alignment < sizeof(void *) || alignment & (alignment - 1)) return 28;
  void *memory = allocate(length, alignment < 16 ? 16 : alignment);
  if (!memory) return 48;
  *result = memory;
  return 0;
}
size __wrap_malloc_usable_size(void *memory) {
  return memory ? ((Block *)memory - 1)->length : 0;
}

// ---- Leaks ------------------------------------------------------------------

static Block *owner(address at) {
  size low = 0, high = own.count;
  while (low < high) {
    size middle = (low + high) / 2;
    if ((address)(own.sorted[middle] + 1) <= at) low = middle + 1;
    else high = middle;
  }
  if (!low) return 0;
  Block *block = own.sorted[low - 1];
  size away = at - (address)(block + 1);
  return away < block->length || !away ? block : 0;
}

static Block *follow(address at, address end, int found, Block *from,
                     Block *waiting) {
  for (at = (at + 3) & ~(address)3; at + 4 <= end; at += 4) {
    if (at == (address)&own) at += sizeof own;
    if (at + 4 > end) break;
    Block *block = owner(*(address *)at);
    if (!block || block == from || block->found >= found) continue;
    if (block->found == reachable) continue;
    block->found = found;
    block->waiting = waiting;
    waiting = block;
  }
  return waiting;
}
static void followAll(Block *waiting, int found, Block *from) {
  while (waiting) {
    Block *block = waiting;
    address at = (address)(block + 1);
    waiting = follow(at, at + block->length, found, from, block->waiting);
  }
}

static void sift(size root, size count) {
  for (;;) {
    size child = root * 2 + 1;
    if (child >= count) return;
    if (child + 1 < count && own.sorted[child + 1] > own.sorted[child]) child++;
    if (own.sorted[root] >= own.sorted[child]) return;
    Block *block = own.sorted[root];
    own.sorted[root] = own.sorted[child];
    own.sorted[child] = block;
    root = child;
  }
}

// After the end of the program: tells about the blocks that nothing points to
// any more. `stack` is where the stack ended, which exit() leaves in use.
__attribute__((export_name("clover_find_leaks"))) void
__clover_find_leaks(address stack) {
  own.count = 0;
  for (Block *block = own.live; block; block = block->next) own.count++;
  if (!own.count) return;
  own.sorted = __real_malloc(own.count * sizeof *own.sorted);
  if (!own.sorted) return;
  size i = 0;
  for (Block *block = own.live; block; block = block->next)
    own.sorted[i++] = block;
  for (i = own.count / 2; i--;) sift(i, own.count);
  for (i = own.count; i-- > 1;) {
    Block *block = own.sorted[0];
    own.sorted[0] = own.sorted[i];
    own.sorted[i] = block;
    sift(0, i);
  }
  Block *waiting =
      follow(PROGRAM, (address)&__heap_base, reachable, 0, 0);
  waiting = follow(stack, STACK_END, reachable, 0, waiting);
  followAll(waiting, reachable, 0);
  // Only the first block of a lost list is worth a message.
  for (i = 0; i < own.count; i++) {
    Block *block = own.sorted[i];
    if (block->found != unknown) continue;
    address at = (address)(block + 1);
    followAll(follow(at, at + block->length, inside, block, 0), inside, block);
  }
  for (i = 0; i < own.count; i++)
    if (own.sorted[i]->found == unknown)
      leak(own.sorted[i]->number, own.sorted[i]->length,
           (address)(own.sorted[i] + 1));
}

// ---- Functions of the C library ---------------------------------------------
// They are compiled without checks, so what they are given is checked before.
// Many others, such as sprintf and fgets, copy with these.

static void apart(const void *to, const void *from, size length) {
  address a = (address)to, b = (address)from;
  if (length && a != b && a < b + length && b < a + length)
    fail(overlapping, a, length, 1);
}
void *__asan_memcpy(void *to, const void *from, size length) {
  check((address)from, length, 0);
  check((address)to, length, 1);
  apart(to, from, length);
  return __real_memcpy(to, from, length);
}
void *__asan_memmove(void *to, const void *from, size length) {
  check((address)from, length, 0);
  check((address)to, length, 1);
  return __real_memmove(to, from, length);
}
void *__asan_memset(void *to, int value, size length) {
  check((address)to, length, 1);
  return __real_memset(to, value, length);
}
void *__wrap_memcpy(void *to, const void *from, size length) {
  return __asan_memcpy(to, from, length);
}
void *__wrap_memmove(void *to, const void *from, size length) {
  return __asan_memmove(to, from, length);
}
void *__wrap_memset(void *to, int value, size length) {
  return __asan_memset(to, value, length);
}

// The length of a text of at most `most` characters, all of which may be read.
static size measured(const char *text, size most) {
  size length = 0;
  while (length < most) {
    address at = (address)text + length;
    if (at < 1024 || at >= memoryEnd() || *shadowOf(at))
      check(at, 1, 0);
    if (!text[length]) break;
    length++;
  }
  return length;
}
#define NO_LIMIT (~(size)0)
size __wrap_strlen(const char *text) { return measured(text, NO_LIMIT); }
char *__wrap_strcpy(char *to, const char *from) {
  size length = measured(from, NO_LIMIT) + 1;
  check((address)to, length, 1);
  apart(to, from, length);
  return __real_memcpy(to, from, length);
}
char *__wrap_strcat(char *to, const char *from) {
  __wrap_strcpy(to + measured(to, NO_LIMIT), from);
  return to;
}
char *__wrap_strncpy(char *to, const char *from, size most) {
  size length = measured(from, most);
  check((address)to, most, 1);
  __real_memcpy(to, from, length);
  __real_memset(to + length, 0, most - length);
  return to;
}
char *__wrap_strncat(char *to, const char *from, size most) {
  size length = measured(from, most);
  char *end = to + measured(to, NO_LIMIT);
  check((address)end, length + 1, 1);
  __real_memcpy(end, from, length);
  end[length] = 0;
  return to;
}
int __wrap_strncmp(const char *left, const char *right, size most) {
  for (size i = 0; i < most; i++) {
    check((address)left + i, 1, 0);
    check((address)right + i, 1, 0);
    if (left[i] != right[i]) return (byte)left[i] - (byte)right[i];
    if (!left[i]) return 0;
  }
  return 0;
}
int __wrap_strcmp(const char *left, const char *right) {
  return __wrap_strncmp(left, right, NO_LIMIT);
}

// How many bytes can be written there, up to `most`.
static size roomAt(address at, size most) {
  check(at, 1, 1);
  if (most > memoryEnd() - at) most = memoryEnd() - at;
  address bad = firstBad(at, most);
  return bad ? bad - at : most;
}

// These read what fits, and at most one more to see that it was too much.
char *__wrap_fgets(char *to, int most, void *file) {
  if (most < 1) return __real_fgets(to, most, file);
  size room = roomAt((address)to, most);
  int limit = room < (size)most ? (int)room + 1 : most;
  char *result = __real_fgets(to, limit, file);
  if (result && room < (size)most && __real_strlen(to) >= room)
    report((address)to + room, 1, 1);
  return result;
}
size __wrap_fread(void *to, size each, size count, void *file) {
  if (!each || !count) return 0;
  size room = roomAt((address)to, each * count) / each;
  size result = __real_fread(to, each, room < count ? room : count, file);
  byte more;
  if (room < count && result == room && __real_fread(&more, 1, 1, file))
    report((address)to + room * each, 1, 1);
  return result;
}

// For sprintf too. It writes as much as fits, and its result tells what it would
// have written.
int __wrap_vsnprintf(char *to, size most, const char *format,
                     __builtin_va_list values) {
  address at = (address)to;
  size room = most ? roomAt(at, most) : 0;
  int length = __real_vsnprintf(to, room, format, values);
  if (room < most && length >= 0 && (size)length >= room)
    report(at + room, 1, 1);
  return length;
}

// scanf("%s", name) writes as much as is typed. So it only gets as much as fits
// and one character more, for which there is always room in the edge.
int __wrap_vfscanf(void *file, const char *format, __builtin_va_list values) {
  char limited[1024];
  struct {
    char *text;
    size room;
  } texts[32];
  size out = 0, count = 0;
  // Clang passes these as a row of places in memory.
  byte *value = *(byte **)&values;
  const char *at = format;
#define PUT(character)                                                         \
  do {                                                                         \
    if (out >= sizeof limited - 16) goto asIs;                                 \
    limited[out++] = (character);                                              \
  } while (0)
  while (*at) {
    if (*at != '%') {
      PUT(*at++);
      continue;
    }
    PUT(*at++);
    if (*at == '%') {
      PUT(*at++);
      continue;
    }
    int ignored = *at == '*';
    if (ignored) PUT(*at++);
    size width = 0;
    while (*at >= '0' && *at <= '9') width = width * 10 + (*at++ - '0');
    // "%2$s" and "%ms" do more than this understands.
    if (*at == '$' || *at == 'm') goto asIs;
    const char *kind = at;
    while (*at == 'h' || *at == 'l' || *at == 'j' || *at == 'z' || *at == 't' ||
           *at == 'L')
      at++;
    int text = (*at == 's' || *at == '[' || *at == 'c') && *kind != 'l';
    if (!ignored && *at) {
      char *to = *(char **)value;
      value += 4;
      if (text) {
        size most = *at == 'c' ? (width ? width : 1) : width + 1;
        if (*at == 'c') check((address)to, most, 1);
        else {
          check((address)to, 1, 1);
          size limit = width ? most : 65536;
          address bad = firstBad((address)to, limit);
          if (bad && count < 32) {
            texts[count].text = to;
            texts[count++].room = bad - (address)to;
            if (!width || width > bad - (address)to) width = bad - (address)to;
          }
        }
      }
    }
    if (width) {
      char digits[12];
      int length = 0;
      for (; width; width /= 10) digits[length++] = '0' + width % 10;
      while (length) PUT(digits[--length]);
    }
    while (kind < at) PUT(*kind++);
    if (!*at) break;
    if (*at == '[') {
      PUT(*at++);
      if (*at == '^') PUT(*at++);
      if (*at == ']') PUT(*at++);
      while (*at && *at != ']') PUT(*at++);
      if (!*at) break;
    }
    PUT(*at++);
  }
  if (!count) goto asIs;
  limited[out] = 0;
  // Empty at first, so that only what is read now counts.
  for (size i = 0; i < count; i++) {
    char *last = texts[i].text + texts[i].room;
    *last = 1;
  }
  int result = __real_vfscanf(file, limited, values);
  for (size i = 0; i < count; i++) {
    address last = (address)texts[i].text + texts[i].room;
    if (!*(char *)last) report(last, 1, 1);
  }
  return result;
asIs:
  return __real_vfscanf(file, format, values);
}

// ---- Calculations -----------------------------------------------------------
// The numbers are those of src/runtime/mistakes.ts.

#define WITH_1(name, number)                                                   \
  void __ubsan_handle_##name(const void *data) {                               \
    valueMistake(number, data, 0, 0);                                          \
  }
#define WITH_2(name, number)                                                   \
  void __ubsan_handle_##name(const void *data, size a) {                       \
    valueMistake(number, data, a, 0);                                          \
  }
#define WITH_3(name, number)                                                   \
  void __ubsan_handle_##name(const void *data, size a, size b) {               \
    valueMistake(number, data, a, b);                                          \
  }
WITH_3(add_overflow_abort, 0)
WITH_3(sub_overflow_abort, 1)
WITH_3(mul_overflow_abort, 2)
WITH_2(negate_overflow_abort, 3)
WITH_3(divrem_overflow_abort, 4)
WITH_3(shift_out_of_bounds_abort, 5)
WITH_2(out_of_bounds_abort, 6)
WITH_2(type_mismatch_v1_abort, 7)
WITH_2(vla_bound_not_positive_abort, 8)
WITH_2(float_cast_overflow_abort, 9)
WITH_2(load_invalid_value_abort, 10)
WITH_1(invalid_builtin_abort, 11)
WITH_1(nonnull_arg_abort, 12)
WITH_2(nonnull_return_v1_abort, 13)
WITH_3(pointer_overflow_abort, 14)
WITH_1(builtin_unreachable, 15)
WITH_1(missing_return, 16)
