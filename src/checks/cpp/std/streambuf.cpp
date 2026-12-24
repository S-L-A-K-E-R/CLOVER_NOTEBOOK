#include <streambuf>
#include <istream>
#include <ostream>
#include <string>
using namespace std;

struct Upper : streambuf {
    string text;
    int overflow(int c) override { return text += c >= 'a' && c <= 'z' ? c - 32 : c, c; }
};
struct Letters : streambuf {
    char letter = 'a' - 1;
    int underflow() override {
        if (letter == 'e') return traits_type::eof();
        letter++, setg(&letter, &letter, &letter + 1);
        return letter;
    }
};
CHECK("streambuf: output of your own") {
    Upper buffer;
    ostream(&buffer) << "abc " << whole(12);
    return buffer.text == "ABC 12";
}
CHECK("streambuf: input of your own") {
    Letters buffer;
    string text;
    istream(&buffer) >> text;
    return text == "abcde";
}
CHECK("basic_streambuf, wstreambuf") {
    static_assert(is_same_v<streambuf, basic_streambuf<char>> && is_same_v<wstreambuf, basic_streambuf<wchar_t>>);
    Letters buffer;
    basic_streambuf<char> &base = buffer;
    return base.sgetc() == 'a' && base.snextc() == 'b';
}
