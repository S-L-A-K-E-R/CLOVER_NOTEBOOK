#include <locale.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static char buffer[256];
/* Format into the buffer and compare the text and the returned length. */
#define FORMATS(expected, ...) \
    (snprintf(buffer, sizeof buffer, __VA_ARGS__) == (int)strlen(expected) && same(buffer, expected))

static int save(const char *path, const char *text) {
    FILE *file = fopen(path, "wb");
    return file && fwrite(text, 1, strlen(text), file) == strlen(text) && !fclose(file);
}
static int holds(const char *path, const char *text) {
    char found[256] = "";
    FILE *file = fopen(path, "rb");
    if (!file) return 0;
    found[fread(found, 1, sizeof found - 1, file)] = 0;
    return !fclose(file) && same(found, text);
}
static int call_vprintf(const char *format, ...) {
    va_list list;
    va_start(list, format);
    int count = vprintf(format, list);
    va_end(list);
    return count;
}
static int call_vfprintf(FILE *file, const char *format, ...) {
    va_list list;
    va_start(list, format);
    int count = vfprintf(file, format, list);
    va_end(list);
    return count;
}
static int call_vsprintf(char *text, const char *format, ...) {
    va_list list;
    va_start(list, format);
    int count = vsprintf(text, format, list);
    va_end(list);
    return count;
}
static int call_vsnprintf(char *text, size_t size, const char *format, ...) {
    va_list list;
    va_start(list, format);
    int count = vsnprintf(text, size, format, list);
    va_end(list);
    return count;
}
static int call_vscanf(const char *format, ...) {
    va_list list;
    va_start(list, format);
    int count = vscanf(format, list);
    va_end(list);
    return count;
}
static int call_vfscanf(FILE *file, const char *format, ...) {
    va_list list;
    va_start(list, format);
    int count = vfscanf(file, format, list);
    va_end(list);
    return count;
}
static int call_vsscanf(const char *text, const char *format, ...) {
    va_list list;
    va_start(list, format);
    int count = vsscanf(text, format, list);
    va_end(list);
    return count;
}

/* Terminal */
CHECK("printf") {
    // prints: Clover 42
    return printf("%s %d\n", str("Clover"), 42) == 10;
}
CHECK("puts") {
    // prints: a line
    return puts("a line") >= 0;
}
CHECK("putchar, putc, fputc") {
    // prints: abc
    return putchar('a') == 'a' && putc('b', stdout) == 'b' && fputc('c', stdout) == 'c';
}
CHECK("vprintf") {
    // prints: 7 leaves
    return call_vprintf("%d %s", 7, "leaves") == 8;
}
CHECK("stdin, stdout, stderr") {
    // prints: out
    // errors: err
    fprintf(stdout, "out");
    fprintf(stderr, "err");
    return stdin != stdout && stdout != stderr;
}
CHECK("perror") {
    // errors: Clover: 
    remove("no-such-file.txt");
    perror("Clover");
    return 1;
}
CHECK("getchar, getc") {
    // input: xy
    return getchar() == 'x' && getc(stdin) == 'y' && getchar() == '\n';
}
CHECK("scanf") {
    // input: 42 clover 2.5
    int number = 0;
    double value = 0;
    char word[16] = "";
    int count = scanf("%d %15s %lf", &number, word, &value);
    getchar();
    return count == 3 && number == 42 && same(word, "clover") && value == 2.5;
}
CHECK("vscanf") {
    // input: 5 6
    int a = 0, b = 0, count = call_vscanf("%d %d", &a, &b);
    getchar();
    return count == 2 && a == 5 && b == 6;
}

/* Formatting */
CHECK("printf: %d %i %u %o %x %X %c %s %%") {
    return FORMATS("-5 6 7 10 ff FF c str %", "%d %i %u %o %x %X %c %s %%", -5, 6, 7u, 8u, 255u, 255u, 'c', "str");
}
CHECK("printf: flags, width and precision") {
    return FORMATS("[   42] [42   ] [00042] [+42] [ 42] [0x2a] [ 1.50] [cl]", "[%5d] [%-5d] [%05d] [%+d] [% d] [%#x] [%5.2f] [%.2s]",
                   42, 42, 42, 42, 42, 42u, 1.5, "clover") && FORMATS("[  7] [3.14]", "[%*d] [%.*f]", 3, 7, 2, 3.14159);
}
CHECK("printf: %hhd %hd %ld %lld %jd %zu %td") {
    return FORMATS("-1 -2 -3 -9000000000 -4 5 -6", "%hhd %hd %ld %lld %jd %zu %td", (signed char)-1, (short)-2, -3L,
                   -9000000000LL, (long long)-4, (size_t)5, -6);
}
CHECK("printf: %f %e %E %g %G %a %A") {
    return FORMATS("1.500000 1.500000e+00 1.500000E+00 1e-05 1E-05 0x1.8p+0 0X1.8P+0", "%f %e %E %g %G %a %A", 1.5, 1.5, 1.5,
                   1e-5, 1e-5, 1.5, 1.5);
}
CHECK("printf: %Lf") { return FORMATS("1.50", "%.2Lf", numl(1.5L)); }
CHECK("printf: %p %n") {
    int count = 0;
    snprintf(buffer, sizeof buffer, "four%n", &count);
    return count == 4 && snprintf(buffer, sizeof buffer, "%p", (void *)&count) > 0;
}
CHECK("printf: %ls %lc") { return setlocale(LC_ALL, "") && FORMATS("caf\u00e9 \u00e9", "%ls %lc", L"caf\u00e9", L'\u00e9'); }
CHECK("sprintf") { return sprintf(buffer, "%s-%d", str("id"), 9) == 4 && same(buffer, "id-9"); }
CHECK("snprintf") { return snprintf(buffer, 4, "%s", str("clover")) == 6 && same(buffer, "clo"); }
CHECK("vsprintf") { return call_vsprintf(buffer, "%d%c", 4, 'x') == 2 && same(buffer, "4x"); }
CHECK("vsnprintf") { return call_vsnprintf(buffer, 3, "%d", 12345) == 5 && same(buffer, "12"); }

/* Parsing */
CHECK("sscanf") {
    int a = 0, b = 0;
    return sscanf(str("10,20"), "%d,%d", &a, &b) == 2 && a == 10 && b == 20 && sscanf(str(""), "%d", &a) == EOF;
}
CHECK("vsscanf") {
    int value = 0;
    return call_vsscanf("0x1f", "%x", &value) == 1 && value == 31;
}
CHECK("scanf: %d %i %u %o %x %c %s") {
    int d, i;
    unsigned u, o, x;
    char c, s[8];
    return sscanf(str("-5 0x10 7 17 ff q word"), "%d %i %u %o %x %c %7s", &d, &i, &u, &o, &x, &c, s) == 7 && d == -5 &&
           i == 16 && u == 7 && o == 15 && x == 255 && c == 'q' && same(s, "word");
}
CHECK("scanf: %hhd %hd %ld %lld %jd %zu %td") {
    signed char hh;
    short h;
    long l;
    long long ll, j;
    size_t z;
    int t;
    return sscanf(str("-1 -2 -3 -9000000000 -4 5 -6"), "%hhd %hd %ld %lld %jd %zu %td", &hh, &h, &l, &ll, &j, &z, &t) == 7 &&
           hh == -1 && h == -2 && l == -3 && ll == -9000000000 && j == -4 && z == 5 && t == -6;
}
CHECK("scanf: %f %lf") {
    float f = 0;
    double d = 0;
    return sscanf(str("1.5 -2.5e2"), "%f %lf", &f, &d) == 2 && f == 1.5f && d == -250;
}
CHECK("scanf: %Lf") {
    long double value = 0;
    return sscanf(str("1.5"), "%Lf", &value) == 1 && value == 1.5L;
}
CHECK("scanf: %[a-z] %*d %n") {
    char word[8] = "";
    int count = 0;
    return sscanf(str("abc123;"), "%7[a-z]%*d%n", word, &count) == 1 && same(word, "abc") && count == 6;
}

/* Files */
CHECK("FILE, fopen, fclose") {
    FILE *file = fopen("open.txt", "w");
    return file && !fclose(file) && !fopen("no-such-file.txt", "r");
}
CHECK("fopen: r w a r+ w+ a+ wx") {
    char found[8] = "";
    if (!save("modes.txt", "one")) return 0;
    FILE *file = fopen("modes.txt", "a");
    if (!file || fputs("two", file) < 0 || fclose(file) || !holds("modes.txt", "onetwo")) return 0;
    file = fopen("modes.txt", "r+");
    if (!file || fputs("ONE", file) < 0 || fclose(file) || !holds("modes.txt", "ONEtwo")) return 0;
    file = fopen("modes.txt", "a+");
    if (!file || fputs("!", file) < 0 || fclose(file) || !holds("modes.txt", "ONEtwo!")) return 0;
    file = fopen("modes.txt", "w+");
    if (!file || fputs("new", file) < 0) return 0;
    rewind(file);
    if (!fgets(found, sizeof found, file) || fclose(file) || !same(found, "new")) return 0;
    return !fopen("modes.txt", "wx");
}
CHECK("fwrite, fread") {
    int values[] = {1, 2, 3}, read[3] = {0};
    FILE *file = fopen("data.bin", "wb");
    if (!file || fwrite(values, sizeof *values, 3, file) != 3 || fclose(file)) return 0;
    file = fopen("data.bin", "rb");
    return file && fread(read, sizeof *read, 3, file) == 3 && !fclose(file) && !memcmp(values, read, sizeof read);
}
CHECK("fprintf") {
    FILE *file = fopen("print.txt", "w");
    return file && fprintf(file, "%d%%", 50) == 3 && !fclose(file) && holds("print.txt", "50%");
}
CHECK("vfprintf") {
    FILE *file = fopen("print.txt", "w");
    return file && call_vfprintf(file, "%c%c", 'o', 'k') == 2 && !fclose(file) && holds("print.txt", "ok");
}
CHECK("fscanf") {
    int a = 0, b = 0;
    FILE *file = save("scan.txt", "3\n4\n") ? fopen("scan.txt", "r") : 0;
    return file && fscanf(file, "%d%d", &a, &b) == 2 && !fclose(file) && a == 3 && b == 4;
}
CHECK("vfscanf") {
    int value = 0;
    FILE *file = save("scan.txt", "77") ? fopen("scan.txt", "r") : 0;
    return file && call_vfscanf(file, "%d", &value) == 1 && !fclose(file) && value == 77;
}
CHECK("fgets") {
    char line[16];
    FILE *file = save("lines.txt", "first\nlast") ? fopen("lines.txt", "r") : 0;
    if (!file) return 0;
    int first = fgets(line, sizeof line, file) && same(line, "first\n");
    int last = fgets(line, sizeof line, file) && same(line, "last");
    int end = !fgets(line, sizeof line, file);
    return !fclose(file) && first && last && end;
}
CHECK("fputs") {
    FILE *file = fopen("put.txt", "w");
    return file && fputs("text", file) >= 0 && !fclose(file) && holds("put.txt", "text");
}
CHECK("fgetc, ungetc") {
    FILE *file = save("char.txt", "ab") ? fopen("char.txt", "r") : 0;
    return file && fgetc(file) == 'a' && ungetc('z', file) == 'z' && fgetc(file) == 'z' && fgetc(file) == 'b' && !fclose(file);
}
CHECK("feof, EOF, clearerr") {
    FILE *file = save("end.txt", "a") ? fopen("end.txt", "r") : 0;
    if (!file || fgetc(file) != 'a' || feof(file) || fgetc(file) != EOF || !feof(file)) return 0;
    clearerr(file);
    return !feof(file) && !fclose(file);
}
CHECK("ferror") {
    FILE *file = save("error.txt", "a") ? fopen("error.txt", "r") : 0;
    if (!file || ferror(file)) return 0;
    fputc('x', file);
    int failed = ferror(file);
    fclose(file);
    return failed != 0;
}
CHECK("fseek, ftell, rewind, SEEK_SET, SEEK_CUR, SEEK_END") {
    FILE *file = save("seek.txt", "0123456789") ? fopen("seek.txt", "r") : 0;
    if (!file || fseek(file, 4, SEEK_SET) || fgetc(file) != '4' || fseek(file, 2, SEEK_CUR) || fgetc(file) != '7') return 0;
    if (fseek(file, -1, SEEK_END) || ftell(file) != 9 || fgetc(file) != '9') return 0;
    rewind(file);
    return ftell(file) == 0 && fgetc(file) == '0' && !fclose(file);
}
CHECK("fpos_t, fgetpos, fsetpos") {
    fpos_t place;
    FILE *file = save("place.txt", "abc") ? fopen("place.txt", "r") : 0;
    if (!file || fgetc(file) != 'a' || fgetpos(file, &place) || fgetc(file) != 'b' || fgetc(file) != 'c') return 0;
    return !fsetpos(file, &place) && fgetc(file) == 'b' && !fclose(file);
}
CHECK("fflush") {
    FILE *file = fopen("flush.txt", "w");
    if (!file || fputs("now", file) < 0 || fflush(file)) return 0;
    int visible = holds("flush.txt", "now");
    return !fclose(file) && visible;
}
CHECK("setvbuf, _IOFBF, _IOLBF, _IONBF") {
    static char space[64];
    FILE *file = fopen("buffer.txt", "w");
    if (!file || setvbuf(file, space, _IOFBF, sizeof space) || fputs("held", file) < 0 || !holds("buffer.txt", "")) return 0;
    if (fclose(file)) return 0;
    file = fopen("buffer.txt", "w");
    if (!file || setvbuf(file, 0, _IONBF, 0) || fputs("direct", file) < 0 || !holds("buffer.txt", "direct")) return 0;
    if (fclose(file)) return 0;
    file = fopen("buffer.txt", "w");
    return file && !setvbuf(file, space, _IOLBF, sizeof space) && !fclose(file);
}
CHECK("setbuf, BUFSIZ") {
    static char space[BUFSIZ];
    FILE *file = fopen("buffer.txt", "w");
    if (!file) return 0;
    setbuf(file, space);
    return BUFSIZ >= 256 && fputs("ok", file) >= 0 && !fclose(file) && holds("buffer.txt", "ok");
}
CHECK("freopen") {
    FILE *file = fopen("before.txt", "w");
    if (!file) return 0;
    file = freopen("after.txt", "w", file);
    return file && fputs("moved", file) >= 0 && !fclose(file) && holds("after.txt", "moved");
}
CHECK("remove") {
    return save("remove.txt", "x") && !remove("remove.txt") && !fopen("remove.txt", "r") && remove("remove.txt");
}
CHECK("rename") {
    return save("old.txt", "kept") && !rename("old.txt", "new.txt") && holds("new.txt", "kept") && !fopen("old.txt", "r");
}
CHECK("size_t, NULL, FILENAME_MAX, FOPEN_MAX") {
    return sizeof(size_t) == sizeof(sizeof 1) && fopen("no-such-file.txt", "r") == NULL && FILENAME_MAX >= 100 && FOPEN_MAX >= 8;
}
CHECK("tmpfile") {
    FILE *file = tmpfile(), *other = tmpfile();
    char text[4] = "";
    bool works = file && other && fputs("abc", file) >= 0 && fputs("x", other) >= 0;
    if (!works) return false;
    rewind(file);
    return fgets(text, 4, file) && !strcmp(text, "abc") && !fclose(file) && !fclose(other);
}
CHECK("tmpnam, L_tmpnam, TMP_MAX") {
    char name[L_tmpnam], other[L_tmpnam];
    if (tmpnam(name) != name || !tmpnam(other) || !strcmp(name, other) || TMP_MAX < 25) return false;
    FILE *file = fopen(name, "w");
    return file && !fclose(file) && !remove(name);
}
CHECK("getchar: end of input") {
    // input: last
    while (getchar() != '\n') {}
    return getchar() == EOF && feof(stdin);
}
