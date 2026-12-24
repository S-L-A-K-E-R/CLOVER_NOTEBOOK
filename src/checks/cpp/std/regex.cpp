#include <regex>
#include <memory_resource>
#include <string>
using namespace std;

CHECK("regex, basic_regex, regex_match, smatch, ssub_match") {
    regex date(R"((\d{4})-(\d\d)-(\d\d))");
    string text = "2026-12-24";
    smatch found;
    basic_regex<char> word("[a-z]+");
    if (!regex_match(text, found, date)) return 0;
    ssub_match year = found[1];
    return found.size() == 4 && year.str() == "2026" && found[3] == "24" && !regex_match(str("ab1"), word) && date.mark_count() == 3;
}
CHECK("regex_search, cmatch, csub_match, match_results, sub_match") {
    cmatch found;
    const char *text = str("say hello there");
    bool any = regex_search(text, found, regex("h(e)llo"));
    match_results<const char *> &same_type = found;
    sub_match<const char *> letter = same_type[1];
    csub_match whole_match = found[0];
    return any && found.position() == 4 && letter.length() == 1 && whole_match == "hello" && found.prefix() == "say " && found.suffix() == " there";
}
CHECK("regex_replace") {
    return regex_replace(string("a1b22"), regex("[0-9]+"), "<$&>") == "a<1>b<22>" &&
           regex_replace(string("x y"), regex("(\\w) (\\w)"), "$2 $1") == "y x" &&
           regex_replace(string("aa"), regex("a"), "b", regex_constants::format_first_only) == "ba";
}
CHECK("regex_iterator, sregex_iterator, cregex_iterator") {
    string text = "one two three", found;
    regex word("\\w+");
    for (sregex_iterator i(text.begin(), text.end(), word), end; i != end; ++i) found += (*i)[0].str() + '.';
    const char *plain = "a b";
    cregex_iterator first(plain, plain + 3, word);
    static_assert(is_same_v<cregex_iterator, regex_iterator<const char *>>);
    return found == "one.two.three." && first->str() == "a";
}
CHECK("regex_token_iterator, sregex_token_iterator, cregex_token_iterator") {
    string text = "a, b,c", found;
    regex comma(",\\s*");
    for (sregex_token_iterator i(text.begin(), text.end(), comma, -1), end; i != end; ++i) found += i->str();
    const char *plain = "k=v";
    regex pair("(\\w)=(\\w)");
    cregex_token_iterator value(plain, plain + 3, pair, 2);
    static_assert(is_same_v<cregex_token_iterator, regex_token_iterator<const char *>>);
    return found == "abc" && value->str() == "v";
}
CHECK("regex: ignored case, lookahead, back references and lazy matches") {
    smatch found;
    string html = "<b>x</b><b>y</b>";
    return regex_match("CLOVER", regex("clover", regex::icase)) && regex_match("abab", regex("(ab)\\1")) &&
           regex_search(string("price 5"), regex("\\w+(?= 5)")) && regex_search(html, found, regex("<b>.*?</b>")) && found.length() == 8;
}
CHECK("regex: basic, extended, grep and awk grammars") {
    return regex_match("aab", regex("a\\{2\\}b", regex::basic)) && regex_match("aab", regex("a{2}b", regex::extended)) &&
           regex_search("b", regex("a\nb", regex::grep)) && regex_match("a/b", regex("a\\/b", regex::awk));
}
CHECK("regex_error, regex_constants::error_type, regex_constants::syntax_option_type, regex_constants::match_flag_type") {
    regex_constants::syntax_option_type syntax = regex_constants::ECMAScript;
    regex_constants::match_flag_type at_start = regex_constants::match_continuous;
    if (regex_search("xa", regex("a", syntax), at_start)) return 0;
    try { regex bad(str("(a")); } catch (const regex_error &e) {
        regex_constants::error_type code = e.code();
        return code == regex_constants::error_paren;
    }
    return 0;
}
CHECK("wregex, wsmatch, wcmatch, wssub_match, wcsub_match") {
    wstring text = L"\u00e9t\u00e9 12";
    wsmatch found;
    wcmatch plain;
    if (!regex_search(text, found, wregex(L"\\d+")) || !regex_match(L"ab", plain, wregex(L"(a)b"))) return 0;
    wssub_match number = found[0];
    wcsub_match letter = plain[1];
    return number == L"12" && letter == L"a";
}
CHECK("wsregex_iterator, wcregex_iterator, wsregex_token_iterator, wcregex_token_iterator") {
    wstring text = L"a b";
    wregex word(L"\\w");
    wsregex_iterator a(text.begin(), text.end(), word);
    wcregex_iterator b(text.c_str(), text.c_str() + 3, word);
    wsregex_token_iterator c(text.begin(), text.end(), word);
    wcregex_token_iterator d(text.c_str(), text.c_str() + 3, word);
    return a->str() == L"a" && b->str() == L"a" && *++c == L"b" && *++d == L"b";
}
CHECK("regex_traits") {
    regex_traits<char> traits;
    return traits.value('f', 16) == 15 && traits.translate_nocase('A') == 'a' && traits.length(str("abc")) == 3;
}
CHECK("pmr::smatch, pmr::cmatch, pmr::wsmatch, pmr::wcmatch, pmr::match_results") {
    pmr::monotonic_buffer_resource pool;
    pmr::cmatch a(&pool);
    pmr::smatch b(&pool);
    pmr::wcmatch c(&pool);
    pmr::wsmatch d(&pool);
    pmr::match_results<const char *> &e = a;
    pmr::string text("x7", &pool);
    return regex_match("7", a, regex("\\d")) && e[0] == "7" && a.get_allocator().resource() == &pool && b.empty() && regex_match(L"z", c, wregex(L"z")) && d.empty();
}
