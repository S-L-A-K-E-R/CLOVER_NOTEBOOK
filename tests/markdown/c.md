```c
/* Block
   comment */
#include "list.h"
#define MAX(a, b) ((a) > (b) ? (a) : (b))
#define NAME "clover" // c
#ifdef DEBUG
#undef N
#endif
#if defined(X) && N > 3
#elif 0
#else
#error "no"
#endif
#pragma once
typedef unsigned int u32;
typedef struct node { int value; struct node *next; uint8_t data[4]; } Node;
enum color { RED, GREEN = 2 };
union u { float f; };
static inline double area(const Shape *s, size_t n);
extern volatile long long total;
bool ok = true;
int main(int argc, char **argv) {
    Node *list = malloc(sizeof(Node));
    list->value = 1; list[0].next = NULL;
    char c = 'x', nl = '\n';
    float f = 1.5f; unsigned x = 0xFFu;
    int (*fp)(int) = &callback;
    if (!list || x == 3) { goto end; } else if (a) b++;
    while (1) { break; continue; }
    do { x += 2; x <<= 1; } while (x);
    switch (c) { case 'a': case RED: default: break; }
    list->next->fn(1, "a" "b");
    MAX(1, 2);
    printf("%s\n", argv[0]);
    struct point p = { .x = 1, .y = 2 };
    int y = (int)f, z = 1; x = ~x;
    fprintf(stderr, "%d", EOF);
end:
    return a ? b : c;
}
void nothing(void) {}
```
```C
int x;
```
```h
int x;
```
```unknownlang
int x;
```
```c title="a.c"
int x;
```
~~~text
int x;
~~~
```console
$ make
```
