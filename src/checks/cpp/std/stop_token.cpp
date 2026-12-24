#include <stop_token>
using namespace std;

CHECK("stop_source, stop_token, stop_callback") {
    stop_source source;
    stop_token token = source.get_token();
    int called = 0;
    stop_callback tell(token, [&] { called++; });
    bool before = token.stop_requested(), first = source.request_stop(), second = source.request_stop();
    return !before && first && !second && called == whole(1) && token.stop_requested() && token.stop_possible();
}
CHECK("nostopstate, nostopstate_t") {
    stop_source none(nostopstate);
    static_assert(is_same_v<decltype(nostopstate), const nostopstate_t>);
    return !none.stop_possible() && whole(1);
}
