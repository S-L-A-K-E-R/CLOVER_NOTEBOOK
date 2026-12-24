#include "stb_ds.h"

/* In C++, hash maps take the address of a key, so a plain value needs a
   place first. A desktop compiler asks for the same. */
#ifdef __cplusplus
template <typename T> static T &placed(T &&value) { return static_cast<T &>(value); }
#else
#define placed(value) (value)
#endif

typedef struct { int key; int value; } Number;
typedef struct { char *key; int value; } Word;
/* 0, 1, 2, 3, 4 */
static int *five(void) {
    int *values = NULL;
    for (int i = 0; i < 5; i++) arrput(values, i);
    return values;
}
static int holds(int *values, int count, const int *expected) {
    int equal = arrlen(values) == count && !memcmp(values, expected, count * sizeof *values);
    arrfree(values);
    return equal && !values;
}
#define HOLDS(values, ...) holds(values, sizeof((int[]){__VA_ARGS__}) / sizeof(int), (int[]){__VA_ARGS__})
static Number *numbers(void) {
    Number *map = NULL;
    for (int i = 0; i < 1000; i++) hmput(map, placed(i * 7), i);
    return map;
}
static Word *words(void) {
    Word *map = NULL;
    sh_new_strdup(map);
    char key[8] = "key0";
    for (int i = 0; i < 5; i++, key[3]++) shput(map, key, i);
    return map;
}

/* Arrays */
CHECK("arrput, arrpush, arrlen, arrlenu, arrfree") {
    int *values = NULL;
    if (arrlen(values) != 0) return 0;
    for (int i = 0; i < 1000; i++) arrput(values, i);
    arrpush(values, 1000);
    int right = arrlen(values) == 1001 && arrlenu(values) == 1001 && values[999] == 999 && values[1000] == 1000;
    arrfree(values);
    return right && !values;
}
CHECK("arrpop, arrlast") {
    int *values = five();
    return arrlast(values) == 4 && arrpop(values) == 4 && arrlast(values) == 3 && HOLDS(values, 0, 1, 2, 3);
}
CHECK("arrins, arrinsn") {
    int *values = five();
    arrins(values, 1, 9);
    arrinsn(values, 0, 2);
    values[0] = values[1] = 7;
    return HOLDS(values, 7, 7, 0, 9, 1, 2, 3, 4);
}
CHECK("arraddn, arraddnptr, arraddnindex") {
    int *values = five(), *added = arraddnptr(values, 1);
    *added = 5;
    int index = arraddnindex(values, 1);
    values[index] = 6;
    arraddn(values, 1);
    values[7] = 7;
    return index == 6 && HOLDS(values, 0, 1, 2, 3, 4, 5, 6, 7);
}
CHECK("arrdel, arrdeln, arrdelswap") {
    int *values = five();
    arrdel(values, 1);
    arrdelswap(values, 0);
    arrdeln(values, 1, 1);
    return HOLDS(values, 4, 3);
}
CHECK("arrsetlen, arrclear") {
    int *values = five();
    arrsetlen(values, 2);
    int short_length = arrlen(values) == 2;
    arrclear(values);
    int empty = arrlen(values) == 0 && values;
    arrput(values, 8);
    return short_length && empty && HOLDS(values, 8);
}
CHECK("arrsetcap, arrcap") {
    int *values = NULL;
    arrsetcap(values, 100);
    int right = arrcap(values) >= 100 && arrlen(values) == 0;
    arrfree(values);
    return right;
}

/* Hash maps */
CHECK("hmput, hmget, hmgeti, hmlen, hmlenu, hmfree") {
    Number *map = numbers();
    int right = hmlen(map) == 1000 && hmlenu(map) == 1000 && hmget(map, placed(700)) == 100 && hmgeti(map, placed(700)) == 100 && hmgeti(map, placed(1)) == -1;
    hmput(map, placed(700), -5);
    right &= hmlen(map) == 1000 && hmget(map, placed(700)) == -5;
    hmfree(map);
    return right && !map;
}
CHECK("hmputs, hmgets") {
    Number *map = NULL;
    hmputs(map, placed(((Number){3, 4})));
    int right = hmgets(map, placed(3)).value == 4;
    hmfree(map);
    return right;
}
CHECK("hmgetp, hmgetp_null") {
    Number *map = numbers();
    hmgetp(map, placed(7))->value = 50;
    int right = hmget(map, placed(7)) == 50 && hmgetp_null(map, placed(7))->value == 50 && !hmgetp_null(map, placed(1));
    hmfree(map);
    return right;
}
CHECK("hmdel") {
    Number *map = numbers();
    int right = hmdel(map, placed(7)) == 1 && hmdel(map, placed(7)) == 0 && hmlen(map) == 999 && hmgeti(map, placed(7)) == -1 && hmget(map, placed(14)) == 2;
    hmfree(map);
    return right;
}
CHECK("hmdefault, hmdefaults") {
    Number *map = NULL;
    hmdefault(map, -1);
    int first = hmget(map, placed(5)) == -1;
    hmdefaults(map, ((Number){9, 8}));
    int second = hmgets(map, placed(5)).key == 9 && hmget(map, placed(5)) == 8;
    hmfree(map);
    return first && second;
}
CHECK("hminit, hmget_ts, hmgeti_ts, hmgetp_ts") {
    Number *map = NULL;
    ptrdiff_t temporary;
    hminit(map);
    int empty = map && hmget_ts(map, placed(5), temporary) == 0;
    hmput(map, placed(5), 6);
    int found = hmget_ts(map, placed(5), temporary) == 6 && hmgeti_ts(map, placed(5), temporary) == 0 && hmgetp_ts(map, placed(5), temporary)->value == 6;
    hmfree(map);
    return empty && found;
}

/* Maps with string keys */
CHECK("shput, shget, shgeti, shlen, shlenu, shfree, sh_new_strdup") {
    Word *map = words();
    int right = shlen(map) == 5 && shlenu(map) == 5 && shget(map, "key3") == 3 && shgeti(map, "key3") == 3 && shgeti(map, "none") == -1;
    shfree(map);
    return right && !map;
}
CHECK("sh_new_arena") {
    Word *map = NULL;
    char key[] = "first";
    sh_new_arena(map);
    shput(map, key, 1);
    key[0] = 'x';
    int right = shget(map, "first") == 1 && map[0].key != key;
    shfree(map);
    return right;
}
CHECK("shputi, shputs, shgets") {
    Word *map = NULL;
    int index = shputi(map, "a", 1);
    shputs(map, ((Word){"b", 2}));
    int right = index == 0 && shgets(map, "a").value == 1 && shgets(map, "b").value == 2;
    shfree(map);
    return right;
}
CHECK("shgetp, shgetp_null") {
    Word *map = words();
    shgetp(map, "key1")->value = 50;
    int right = shget(map, "key1") == 50 && shgetp_null(map, "key1")->value == 50 && !shgetp_null(map, "none");
    shfree(map);
    return right;
}
CHECK("shdel") {
    Word *map = words();
    int right = shdel(map, "key1") == 1 && shdel(map, "key1") == 0 && shlen(map) == 4 && shget(map, "key4") == 4;
    shfree(map);
    return right;
}
CHECK("shdefault, shdefaults") {
    Word *map = NULL;
    shdefault(map, -1);
    int first = shget(map, "none") == -1;
    shdefaults(map, ((Word){"other", 8}));
    int second = same(shgets(map, "none").key, "other") && shget(map, "none") == 8;
    shfree(map);
    return first && second;
}
CHECK("shinit, shget_ts, shgeti_ts, shgetp_ts") {
    Word *map = NULL;
    ptrdiff_t temporary;
    shinit(map);
    shput(map, "a", 6);
    int right = shget_ts(map, "a", temporary) == 6 && shgeti_ts(map, "a", temporary) == 0 && shgetp_ts(map, "a", temporary)->value == 6;
    shfree(map);
    return right;
}

/* Helpers */
CHECK("stralloc, strreset") {
    stbds_string_arena arena = {0};
    char text[] = "text", *copy = stralloc(&arena, text);
    int right = copy != text && same(copy, "text");
    strreset(&arena);
    return right && !arena.storage;
}
CHECK("stbds_rand_seed, stbds_hash_string, stbds_hash_bytes") {
    stbds_rand_seed(1234);
    char a[] = "clover", b[] = "clovar";
    return stbds_hash_string(a, 1) != stbds_hash_string(b, 1) && stbds_hash_string(a, 1) != stbds_hash_string(a, 2) &&
           stbds_hash_bytes(a, 6, 1) != stbds_hash_bytes(b, 6, 1) && stbds_hash_bytes(a, 6, 1) == stbds_hash_bytes(a, 6, 1);
}
