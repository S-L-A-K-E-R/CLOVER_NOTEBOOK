/* tmpfile and tmpnam, which the C library lacks because WASI has no folder for
 * temporary files. Clover Notebook has one and names it in TMPDIR, see
 * src/runtime/execute.ts. */
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

/* The folder is empty when a program starts, so counting is enough. A name that
 * is taken is passed over. */
static const char *next_name(char name[static L_tmpnam]) {
    static unsigned int count;
    const char *folder = getenv("TMPDIR");
    if (!folder || strlen(folder) + sizeof "/t0000" > L_tmpnam) folder = "/tmp";
    struct stat facts;
    while (count < TMP_MAX) {
        snprintf(name, L_tmpnam, "%s/t%04u", folder, count++);
        if (stat(name, &facts) && errno == ENOENT) return name;
    }
    return NULL;
}

char *tmpnam(char *name) {
    static char own[L_tmpnam];
    int before = errno;
    char *result = name ? name : own;
    if (!next_name(result)) return NULL;
    errno = before;
    return result;
}

FILE *tmpfile(void) {
    char name[L_tmpnam];
    int before = errno;
    if (!next_name(name)) return NULL;
    int file = open(name, O_RDWR | O_CREAT | O_EXCL);
    if (file < 0) return NULL;
    /* It has no name from here on, and is gone once it is closed. */
    unlink(name);
    FILE *stream = fdopen(file, "w+");
    if (stream) errno = before;
    else close(file);
    return stream;
}
