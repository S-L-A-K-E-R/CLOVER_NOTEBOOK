#include <tgmath.h>

/* A generic macro must return the right value in the type of its argument. */
#define PICKS(fn, ...) (sizeof(fn(numf(0.5f) __VA_ARGS__)) == sizeof(float) && \
    sizeof(fn(num(0.5) __VA_ARGS__)) == sizeof(double) && sizeof(fn(numl(0.5L) __VA_ARGS__)) == sizeof(long double))
#define REAL(fn, x, want) (PICKS(fn) && near(fn(num(x)), want) && near(fn(numf(x)), want))
#define PAIR(fn, x, y, want) (PICKS(fn, , 1.0f) && near(fn(num(x), num(y)), want) && near(fn(numf(x), numf(y)), want))
#define COMPLEX(fn, re, im) (near(creal(fn(CMPLX(num(0.5), 0.25))), re) && near(cimag(fn(CMPLX(num(0.5), 0.25))), im))

CHECK("acos") { return REAL(acos, 0.5, 1.0471975511965979) && COMPLEX(acos, 1.069187473519396, -0.28139605624529274); }
CHECK("asin") { return REAL(asin, 0.5, 0.5235987755982989) && COMPLEX(asin, 0.5016088532755008, 0.28139605624529274); }
CHECK("atan") { return REAL(atan, 0.5, 0.4636476090008061) && COMPLEX(atan, 0.4842544903299662, 0.20058661813123432); }
CHECK("acosh") { return REAL(acosh, 1.5, 0.9624236501192069) && COMPLEX(acosh, 0.28139605624529274, 1.069187473519396); }
CHECK("asinh") { return REAL(asinh, 0.5, 0.48121182505960347) && COMPLEX(asinh, 0.4926756834207706, 0.2243284526346675); }
CHECK("atanh") { return REAL(atanh, 0.5, 0.5493061443340548) && COMPLEX(atanh, 0.5003700000525311, 0.3143981432077165); }
CHECK("cos") { return REAL(cos, 0.5, 0.8775825618903728) && COMPLEX(cos, 0.9051501505596068, -0.12110879604381165); }
CHECK("sin") { return REAL(sin, 0.5, 0.479425538604203) && COMPLEX(sin, 0.494485780933195, 0.22168816414957482); }
CHECK("tan") { return REAL(tan, 0.5, 0.5463024898437905) && COMPLEX(tan, 0.504500702698564, 0.31242069250258875); }
CHECK("cosh") { return REAL(cosh, 0.5, 1.1276259652063807) && COMPLEX(cosh, 1.0925708047319176, 0.12892104172809826); }
CHECK("sinh") { return REAL(sinh, 0.5, 0.5210953054937474) && COMPLEX(sinh, 0.504895714387995, 0.2789791283502615); }
CHECK("tanh") { return REAL(tanh, 0.5, 0.46211715726000974) && COMPLEX(tanh, 0.4854872810241353, 0.19805544995134958); }
CHECK("exp") { return REAL(exp, 0.5, 1.6487212707001282) && COMPLEX(exp, 1.5974665191199127, 0.4079001700783598); }
CHECK("log") { return REAL(log, 0.5, -0.6931471805599453) && COMPLEX(log, -0.5815754049028404, 0.4636476090008061); }
CHECK("sqrt") { return REAL(sqrt, 0.5, 0.7071067811865476) && COMPLEX(sqrt, 0.7276733451126774, 0.17178037486125622); }
CHECK("pow") { return PAIR(pow, 2, 0.5, 1.4142135623730951) && near(creal(pow(CMPLX(num(1), 2), 2)), -3); }
CHECK("fabs") { return REAL(fabs, -2.5, 2.5) && near(fabs(CMPLX(num(3), 4)), 5); }
CHECK("cbrt") { return REAL(cbrt, 27, 3); }
CHECK("ceil") { return REAL(ceil, 2.1, 3); }
CHECK("erf") { return REAL(erf, 0.5, 0.5204998778130465); }
CHECK("erfc") { return REAL(erfc, 0.5, 0.4795001221869535); }
CHECK("exp2") { return REAL(exp2, 1.5, 2.8284271247461903); }
CHECK("expm1") { return REAL(expm1, 0.5, 0.6487212707001282); }
CHECK("floor") { return REAL(floor, 2.9, 2); }
CHECK("lgamma") { return REAL(lgamma, 4.5, 2.453736570842443); }
CHECK("log10") { return REAL(log10, 1000, 3); }
CHECK("log1p") { return REAL(log1p, 0.5, 0.4054651081081644); }
CHECK("log2") { return REAL(log2, 8, 3); }
CHECK("logb") { return REAL(logb, 10, 3); }
CHECK("nearbyint") { return REAL(nearbyint, 2.5, 2); }
CHECK("rint") { return REAL(rint, 2.5, 2); }
CHECK("round") { return REAL(round, 2.5, 3); }
CHECK("tgamma") { return REAL(tgamma, 4.5, 11.631728396567446); }
CHECK("trunc") { return REAL(trunc, -2.9, -2); }
CHECK("atan2") { return PAIR(atan2, 1, -1, 2.356194490192345); }
CHECK("copysign") { return PAIR(copysign, 3, -1, -3); }
CHECK("fdim") { return PAIR(fdim, 5, 3, 2); }
CHECK("fmax") { return PAIR(fmax, 2, 7, 7); }
CHECK("fmin") { return PAIR(fmin, 2, 7, 2); }
CHECK("fmod") { return PAIR(fmod, -7.5, 2, -1.5); }
CHECK("hypot") { return PAIR(hypot, 5, 12, 13); }
CHECK("remainder") { return PAIR(remainder, 7.5, 2, -0.5); }
CHECK("nextafter, nexttoward") {
    return nextafter(numf(1), 2.0f) == 1 + 0x1p-23f && nextafter(num(1), 2) == 1 + 0x1p-52 && nexttoward(numf(1), 2) == 1 + 0x1p-23f;
}
CHECK("fma") { return fma(numf(2), 3.0f, 4.0f) == 10 && sizeof(fma(numf(2), 3.0f, 4.0f)) == sizeof(float) && fma(num(2), 3, 4) == 10; }
CHECK("frexp, ldexp, scalbn, scalbln") {
    int exponent;
    return frexp(numf(12), &exponent) == 0.75f && exponent == 4 && ldexp(numf(0.75f), 4) == 12 && scalbn(num(3), 4) == 48 &&
           scalbln(num(3), 4L) == 48 && sizeof(ldexp(numf(1), 1)) == sizeof(float);
}
CHECK("remquo") {
    int quotient;
    return remquo(num(7.5), 2, &quotient) == -0.5 && (quotient & 7) == 4;
}
CHECK("ilogb, lrint, llrint, lround, llround") {
    return ilogb(num(10)) == 3 && lrint(numf(2.5f)) == 2 && llrint(num(3.5)) == 4 && lround(numf(2.5f)) == 3 && llround(num(-2.5)) == -3;
}
CHECK("carg, cimag, conj, cproj, creal") {
    float complex value = CMPLXF(numf(-1), 1);
    return near(carg(value), 2.356194490192345) && cimag(value) == 1 && creal(value) == -1 && cimag(conj(value)) == -1 &&
           creal(cproj(value)) == -1 && sizeof(creal(value)) == sizeof(float);
}
