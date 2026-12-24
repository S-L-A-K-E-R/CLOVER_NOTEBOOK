#ifndef GREET_H
#define GREET_H

// The header is what programs include. It lists what the library can do.

#include <stddef.h>

// Longer names are cut. clover-library.json sets it for the library and for
// every program that uses it.
#ifndef GREET_MAX_NAME
#define GREET_MAX_NAME 32
#endif

typedef struct {
    const char *word; // Such as "Hello"
    int excitement;   // How many exclamation marks to add
} greet_style;

// Writes a greeting for `name` into `out`, which has room for `size` bytes.
// Returns the length of the whole greeting, like snprintf.
int greet_write(char *out, size_t size, const char *name, greet_style style);

// Prints a greeting on a line of its own.
void greet(const char *name);

#endif
