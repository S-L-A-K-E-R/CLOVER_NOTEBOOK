#include <tgmath.h>

/* Whether a result has a type. */
#define HAS_TYPE(type, value) _Generic((value), type: 1, default: 0)

CHECK("sinpi, exp10, logp1, rsqrt, roundeven, nextup: any type") {
    return HAS_TYPE(float, sinpi(numf(0.5f))) && sinpi(numf(0.5f)) == 1 && HAS_TYPE(long double, sinpi(numl(1))) &&
           HAS_TYPE(double, exp10(2)) && near(exp10(2), 100) && logp1(num(0)) == 0 && rsqrt(num(4)) == 0.5 &&
           HAS_TYPE(float, roundeven(numf(2.5f))) && roundeven(numf(2.5f)) == 2 && nextup(numf(1)) > 1;
}
CHECK("pown, compoundn, rootn, powr, atan2pi: any type") {
    return HAS_TYPE(float, pown(numf(2), 3)) && pown(numf(2), 3) == 8 && near(compoundn(num(0.5), 2), 2.25) &&
           near(rootn(num(8), 3), 2) && near(powr(num(4), 0.5f), 2) && near(atan2pi(num(1), 1), 0.25);
}
CHECK("fmaximum, fminimum, fmaximum_num, fminimum_mag: any type") {
    return HAS_TYPE(float, fmaximum(numf(1), numf(2))) && fmaximum(numf(1), numf(2)) == 2 && fminimum(num(1), 2) == 1 &&
           HAS_TYPE(long double, fmaximum_num(numl(1), 2)) && fminimum_mag(num(-3), 2) == 2;
}
CHECK("fromfp, llogb, canonicalize: any type") {
    return fromfp(numf(2.5f), 1, 8) == 2 && llogb(numl(1024)) == 10;
}
CHECK("fadd, dmul: any type") {
    return HAS_TYPE(float, fadd(num(1), 2)) && fadd(num(1), 2) == 3 && HAS_TYPE(double, dmul(numl(3), 2)) && dmul(numl(3), 2) == 6;
}
CHECK("sqrt: bit-precise integers") { return sqrt((unsigned _BitInt(7))whole(16)) == 4; }
CHECK("conj: real argument") { return creal(conj(num(2))) == 2 && cimag(conj(num(2))) == 0; }
CHECK("__STDC_VERSION_TGMATH_H__") { return __STDC_VERSION_TGMATH_H__ >= 202311L; }
