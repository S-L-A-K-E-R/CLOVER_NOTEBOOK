#include <iosfwd>
using namespace std;

/* Only this header is included, so the types are known but incomplete. */
static istream *in;
static ostream *out;
CHECK("iosfwd") {
    stringstream *text = nullptr;
    fstream *file = nullptr;
    return !in && !out && !text && !file;
}
CHECK("streampos, wstreampos, u8streampos, u16streampos, u32streampos, fpos") {
    streampos *a = nullptr;
    wstreampos *b = a;
    fpos<mbstate_t> *c = b;
    u8streampos *d = nullptr;
    u16streampos *e = nullptr;
    u32streampos *f = nullptr;
    return !c && !d && !e && !f;
}
CHECK("istreambuf_iterator, ostreambuf_iterator") {
    istreambuf_iterator<char> *a = nullptr;
    ostreambuf_iterator<char> *b = nullptr;
    return !a && !b;
}
CHECK("osyncstream, wosyncstream, basic_osyncstream, syncbuf, wsyncbuf, basic_syncbuf") {
    osyncstream *a = nullptr;
    basic_osyncstream<char> *b = a;
    syncbuf *c = nullptr;
    basic_syncbuf<char> *d = c;
    wosyncstream *e = nullptr;
    wsyncbuf *f = nullptr;
    return !b && !d && !e && !f;
}
