#include <complex>
#include <sstream>
using namespace std;

using Complex = complex<double>;
static bool is(Complex a, double x, double y) { return near(a.real(), x) && near(a.imag(), y); }
CHECK("complex, real, imag, abs, arg, norm, conj, polar, proj") {
    Complex a(num(3), 4), b = 2.0 + 1i;
    return is(a * b, 2, 11) && is(a / b, 2, 1) && is(a + b, 5, 5) && is(a - 1.0, 2, 4) && abs(a) == 5 && norm(a) == 25 && is(conj(a), 3, -4) && near(arg(Complex(0, 2)), 1.570796) &&
           is(polar(2.0, 0.0), 2, 0) && proj(a) == a && real(a) == 3 && imag(a) == 4;
}
CHECK("sqrt, exp, log, log10, pow") {
    Complex a(num(3), 4);
    return is(sqrt(Complex(-4)), 0, 2) && is(exp(log(a)), 3, 4) && is(log10(Complex(100)), 2, 0) && is(pow(a, 2), -7, 24) && is(pow(2.0, Complex(3)), 8, 0);
}
CHECK("sin, cos, tan, asin, acos, atan, sinh, cosh, tanh, asinh, acosh, atanh") {
    Complex a(num(0.5), 0.25);
    return is(asin(sin(a)), 0.5, 0.25) && is(acos(cos(a)), 0.5, 0.25) && is(atan(tan(a)), 0.5, 0.25) && is(asinh(sinh(a)), 0.5, 0.25) && is(acosh(cosh(a)), 0.5, 0.25) && is(atanh(tanh(a)), 0.5, 0.25);
}
CHECK("complex: input and output") {
    stringstream both;
    Complex a;
    both << Complex(num(1.5), -2);
    bool shown = both.str() == "(1.5,-2)";
    both >> a;
    return shown && a == Complex(1.5, -2);
}
