#include <string>
#include <memory_resource>
#include <sstream>
#include <vector>
using namespace std;

CHECK("string") {
    string a = "clover", b(3, 'x'), c = a + ' ' + b, d(c, 7);
    a += "!", a.append("?"), a.push_back('.');
    return a == "clover!?." && c == "clover xxx" && d == "xxx" && a.size() == a.length() && a[0] == 'c' && a.back() == '.' &&
           same(a.c_str(), "clover!?.") && string("abc") < "abd";
}
CHECK("string: insert, erase, replace, substr, pop_back") {
    string a = "hello world";
    a.replace(0, 5, "bye"), a.insert(3, ","), a.erase(a.size() - 1), a.pop_back();
    return a == "bye, wor" && a.substr(5, whole(2)) == "wo";
}
CHECK("string: find, rfind, find_first_of, find_last_not_of, starts_with, ends_with, contains, compare") {
    string a = "one two one";
    return a.find("one", 1) == 8 && a.rfind("one") == 8 && a.find('z') == string::npos && a.find_first_of("tw") == 4 &&
           a.find_last_not_of("eno") == 7 && a.starts_with("one") && a.ends_with("one") && a.contains("two") && a.compare("onf") < 0;
}
CHECK("string: resize, reserve, clear, at, resize_and_overwrite") {
    string a;
    a.reserve(whole(200)), a.resize(3, 'a');
    a.resize_and_overwrite(5, [](char *p, size_t) { p[3] = 'b'; return 4; });
    bool filled = a == "aaab" && a.capacity() >= 200;
    a.clear();
    try { return a.at(whole(2)); } catch (const out_of_range &) { return filled && a.empty(); }
}
CHECK("stoi, stol, stoll, stoul, stoull, stof, stod, stold") {
    size_t used;
    return stoi(str("42x"), &used) == 42 && used == 2 && stol("-7") == -7 && stoll("9000000000") == 9000000000 && stoul("ff", nullptr, 16) == 255 &&
           stoull("18446744073709551615") == ~0ull && stof("1.5") == 1.5f && stod("2.25e2") == 225 && stold("0.5") == 0.5L;
}
CHECK("stoi: text that is no number") {
    int caught = 0;
    try { (void)stoi(str("clover")); } catch (const invalid_argument &) { caught++; }
    try { (void)stoi(str("99999999999")); } catch (const out_of_range &) { caught++; }
    return caught == 2;
}
CHECK("to_string, to_wstring") {
    return to_string(whole(-42)) == "-42" && to_string(num(1.5)) == "1.500000" && to_string(~0u) == "4294967295" && to_wstring(7) == L"7";
}
CHECK("getline") {
    istringstream in(str("first line\nsecond;third"));
    string a, b, c;
    getline(in, a), getline(in, b, ';'), getline(in, c);
    return a == "first line" && b == "second" && c == "third" && !getline(in, a);
}
CHECK("wstring, u8string, u16string, u32string, basic_string") {
    wstring a = L"\u00e9t\u00e9";
    u8string b = u8"\u00e9";
    u16string c = u"\U0001F340";
    u32string d = U"\U0001F340";
    basic_string<char> e = "x";
    return a.size() == 3 && b.size() == 2 && c.size() == 2 && d.size() == 1 && d[0] == 0x1F340 && e == "x"s;
}
CHECK("char_traits") {
    using traits = char_traits<char>;
    char copy[4] = {};
    traits::copy(copy, "abc", 3);
    return traits::length(str("four")) == 4 && traits::compare(copy, "abd", 3) < 0 && *traits::find(copy, 3, 'b') == 'b' && traits::eof() == -1;
}
CHECK("erase, erase_if") {
    string a = "a-b-c1";
    return erase(a, '-') == 2 && erase_if(a, [](char c) { return c < 'a'; }) == 1 && a == "abc";
}
CHECK("pmr::string, pmr::wstring, pmr::u8string, pmr::u16string, pmr::u32string, pmr::basic_string") {
    pmr::monotonic_buffer_resource pool;
    pmr::string a("a text that does not fit into the object itself", &pool);
    pmr::wstring b(L"b", &pool);
    pmr::u8string c(u8"c", &pool);
    pmr::u16string d(u"d", &pool);
    pmr::u32string e(U"e", &pool);
    pmr::basic_string<char> f(a, &pool);
    return a == f && a.get_allocator().resource() == &pool && b.size() + c.size() + d.size() + e.size() == 4;
}
