#include <ratio>
#include <type_traits>
using namespace std;

template <class R, long long A, long long B> static constexpr bool is = R::num == A && R::den == B;
using Half = ratio<1, 2>;
using Third = ratio<2, 6>;
CHECK("ratio, ratio_add, ratio_subtract, ratio_multiply, ratio_divide") {
    static_assert(is<Third, 1, 3> && is<ratio_add<Half, Third>, 5, 6> && is<ratio_subtract<Half, Third>, 1, 6> && is<ratio_multiply<Half, Third>, 1, 6> && is<ratio_divide<Half, Third>, 3, 2>);
    return whole(1);
}
CHECK("ratio_equal, ratio_not_equal, ratio_less, ratio_less_equal, ratio_greater, ratio_greater_equal") {
    static_assert(ratio_equal<Third, ratio<1, 3>>::value && ratio_not_equal<Half, Third>::value && ratio_less<Third, Half>::value && ratio_less_equal<Third, Half>::value && ratio_greater<Half, Third>::value &&
                  ratio_greater_equal<Half, Half>::value);
    static_assert(ratio_equal_v<Third, Third> && !ratio_not_equal_v<Third, Third> && ratio_less_v<Third, Half> && ratio_less_equal_v<Third, Third> && !ratio_greater_v<Third, Half> && ratio_greater_equal_v<Half, Third>);
    return whole(1);
}
CHECK("atto, femto, pico, nano, micro, milli, centi, deci, deca, hecto, kilo, mega, giga, tera, peta, exa") {
    static_assert(is<atto, 1, 1000000000000000000> && is<femto, 1, 1000000000000000> && is<pico, 1, 1000000000000> && is<nano, 1, 1000000000> && is<micro, 1, 1000000> && is<milli, 1, 1000> && is<centi, 1, 100> &&
                  is<deci, 1, 10> && is<deca, 10, 1> && is<hecto, 100, 1> && is<kilo, 1000, 1> && is<mega, 1000000, 1> && is<giga, 1000000000, 1> && is<tera, 1000000000000, 1> && is<peta, 1000000000000000, 1> &&
                  is<exa, 1000000000000000000, 1>);
    return whole(1);
}
