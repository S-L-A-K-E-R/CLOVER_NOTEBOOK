#include <limits>
#include <climits>
using namespace std;

CHECK("numeric_limits") {
    using I = numeric_limits<int>;
    using D = numeric_limits<double>;
    double huge = num(D::max());
    return I::max() == INT_MAX && I::min() == INT_MIN && I::digits == 31 && !numeric_limits<unsigned>::is_signed && numeric_limits<long long>::max() == LLONG_MAX && D::is_iec559 && D::digits10 == 15 &&
           huge * 2 == D::infinity() && D::quiet_NaN() != D::quiet_NaN() && D::lowest() == -huge && num(1) + D::epsilon() > 1 && D::denorm_min() > 0 && !numeric_limits<char *>::is_specialized;
}
CHECK("float_round_style, float_denorm_style") {
    float_round_style round = numeric_limits<double>::round_style;
    float_denorm_style denorm = numeric_limits<double>::has_denorm;
    return round == round_to_nearest && denorm == denorm_present && whole(1);
}
