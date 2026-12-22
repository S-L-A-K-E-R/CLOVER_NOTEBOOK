#include <math.h>
#include <errno.h>
#include <limits.h>

/* Run the double, float and long double versions of a function. */
#define ONE(fn, x, want) (near(fn(num(x)), want) && near(fn##f(numf(x)), want) && near(fn##l(numl(x)), want))
#define TWO(fn, x, y, want) \
    (near(fn(num(x), num(y)), want) && near(fn##f(numf(x), numf(y)), want) && near(fn##l(numl(x), numl(y)), want))
#define WHOLE(fn, x, want) (fn(num(x)) == (want) && fn##f(numf(x)) == (want) && fn##l(numl(x)) == (want))

CHECK("acos, acosf, acosl") { return ONE(acos, 0.5, 1.0471975511965979); }
CHECK("asin, asinf, asinl") { return ONE(asin, 0.5, 0.5235987755982989); }
CHECK("atan, atanf, atanl") { return ONE(atan, 0.5, 0.4636476090008061); }
CHECK("cos, cosf, cosl") { return ONE(cos, 0.5, 0.8775825618903728); }
CHECK("sin, sinf, sinl") { return ONE(sin, 0.5, 0.479425538604203); }
CHECK("tan, tanf, tanl") { return ONE(tan, 0.5, 0.5463024898437905); }
CHECK("acosh, acoshf, acoshl") { return ONE(acosh, 1.5, 0.9624236501192069); }
CHECK("asinh, asinhf, asinhl") { return ONE(asinh, 0.5, 0.48121182505960347); }
CHECK("atanh, atanhf, atanhl") { return ONE(atanh, 0.5, 0.5493061443340548); }
CHECK("cosh, coshf, coshl") { return ONE(cosh, 0.5, 1.1276259652063807); }
CHECK("sinh, sinhf, sinhl") { return ONE(sinh, 0.5, 0.5210953054937474); }
CHECK("tanh, tanhf, tanhl") { return ONE(tanh, 0.5, 0.46211715726000974); }
CHECK("exp, expf, expl") { return ONE(exp, 1.5, 4.4816890703380645); }
CHECK("exp2, exp2f, exp2l") { return ONE(exp2, 1.5, 2.8284271247461903); }
CHECK("expm1, expm1f, expm1l") { return ONE(expm1, 0.5, 0.6487212707001282); }
CHECK("log, logf, logl") { return ONE(log, 2.5, 0.9162907318741551); }
CHECK("log10, log10f, log10l") { return ONE(log10, 1000, 3.0); }
CHECK("log1p, log1pf, log1pl") { return ONE(log1p, 0.5, 0.4054651081081644); }
CHECK("log2, log2f, log2l") { return ONE(log2, 10, 3.321928094887362); }
CHECK("cbrt, cbrtf, cbrtl") { return ONE(cbrt, 27, 3); }
CHECK("sqrt, sqrtf, sqrtl") { return ONE(sqrt, 6.25, 2.5); }
CHECK("erf, erff, erfl") { return ONE(erf, 0.5, 0.5204998778130465); }
CHECK("erfc, erfcf, erfcl") { return ONE(erfc, 0.5, 0.4795001221869535); }
CHECK("lgamma, lgammaf, lgammal") { return ONE(lgamma, 4.5, 2.453736570842443); }
CHECK("tgamma, tgammaf, tgammal") { return ONE(tgamma, 4.5, 11.631728396567446); }
CHECK("atan2, atan2f, atan2l") { return TWO(atan2, 1, -1, 2.356194490192345); }
CHECK("hypot, hypotf, hypotl") { return TWO(hypot, 5, 12, 13); }
CHECK("pow, powf, powl") { return TWO(pow, 2, 0.5, 1.4142135623730951); }
CHECK("fmod, fmodf, fmodl") { return TWO(fmod, -7.5, 2, -1.5); }
CHECK("remainder, remainderf, remainderl") { return TWO(remainder, 7.5, 2, -0.5); }
CHECK("copysign, copysignf, copysignl") { return TWO(copysign, 3, -1, -3); }
CHECK("fdim, fdimf, fdiml") { return TWO(fdim, 5, 3, 2) && TWO(fdim, 3, 5, 0); }
CHECK("fmax, fmaxf, fmaxl") { return TWO(fmax, 2, 7, 7) && fmax(num(NAN), 4) == 4; }
CHECK("fmin, fminf, fminl") { return TWO(fmin, 2, 7, 2) && fmin(num(NAN), 4) == 4; }
CHECK("fabs, fabsf, fabsl") { return ONE(fabs, -2.5, 2.5); }
CHECK("ceil, ceilf, ceill") { return WHOLE(ceil, 2.1, 3) && WHOLE(ceil, -2.9, -2); }
CHECK("floor, floorf, floorl") { return WHOLE(floor, 2.9, 2) && WHOLE(floor, -2.1, -3); }
CHECK("trunc, truncf, truncl") { return WHOLE(trunc, 2.9, 2) && WHOLE(trunc, -2.9, -2); }
CHECK("round, roundf, roundl") { return WHOLE(round, 2.5, 3) && WHOLE(round, -2.5, -3); }
CHECK("nearbyint, nearbyintf, nearbyintl") {
    return WHOLE(nearbyint, 2.5, 2) && WHOLE(nearbyint, 3.5, 4);
}
CHECK("rint, rintf, rintl") { return WHOLE(rint, 2.5, 2) && WHOLE(rint, 3.5, 4); }
CHECK("lrint, lrintf, lrintl") { return WHOLE(lrint, 2.5, 2) && WHOLE(lrint, -3.5, -4); }
CHECK("llrint, llrintf, llrintl") { return WHOLE(llrint, 2.5, 2) && WHOLE(llrint, -3.5, -4); }
CHECK("lround, lroundf, lroundl") { return WHOLE(lround, 2.5, 3) && WHOLE(lround, -2.5, -3); }
CHECK("llround, llroundf, llroundl") { return WHOLE(llround, 2.5, 3) && WHOLE(llround, -2.5, -3); }
CHECK("ilogb, ilogbf, ilogbl") { return WHOLE(ilogb, 10, 3) && WHOLE(ilogb, 0.25, -2); }
CHECK("logb, logbf, logbl") { return WHOLE(logb, 10, 3) && WHOLE(logb, 0.25, -2); }
CHECK("frexp, frexpf, frexpl") {
    int a, b, c;
    return frexp(num(12), &a) == 0.75 && frexpf(numf(12), &b) == 0.75f && frexpl(numl(12), &c) == 0.75L && a == 4 &&
           b == 4 && c == 4;
}
CHECK("ldexp, ldexpf, ldexpl") { return ldexp(num(0.75), 4) == 12 && ldexpf(numf(0.75f), 4) == 12 && ldexpl(numl(0.75L), 4) == 12; }
CHECK("scalbn, scalbnf, scalbnl") { return scalbn(num(3), 4) == 48 && scalbnf(numf(3), 4) == 48 && scalbnl(numl(3), 4) == 48; }
CHECK("scalbln, scalblnf, scalblnl") {
    return scalbln(num(3), 4L) == 48 && scalblnf(numf(3), 4L) == 48 && scalblnl(numl(3), 4L) == 48;
}
CHECK("modf, modff, modfl") {
    double a;
    float b;
    long double c;
    return modf(num(-3.25), &a) == -0.25 && a == -3 && modff(numf(-3.25f), &b) == -0.25f && b == -3 &&
           modfl(numl(-3.25L), &c) == -0.25L && c == -3;
}
CHECK("remquo, remquof, remquol") {
    int a, b, c;
    return remquo(num(7.5), 2, &a) == -0.5 && remquof(numf(7.5f), 2, &b) == -0.5f && remquol(numl(7.5L), 2, &c) == -0.5L &&
           (a & 7) == 4 && (b & 7) == 4 && (c & 7) == 4;
}
CHECK("fma, fmaf, fmal") {
    /* The product needs more digits than each type holds before the addition. */
    return fma(num(1 + 0x1p-30), 1 + 0x1p-30, -1 - 0x1p-29) == 0x1p-60 &&
           fmaf(numf(1 + 0x1p-15f), 1 + 0x1p-15f, -1 - 0x1p-14f) == 0x1p-30f && fmal(numl(2), 3, 4) == 10;
}
CHECK("nextafter, nextafterf, nextafterl") {
    return nextafter(num(1), 2) == 1 + 0x1p-52 && nextafterf(numf(1), 2) == 1 + 0x1p-23f &&
           nextafterl(numl(1), 2) == 1 + 0x1p-112L;
}
CHECK("nexttoward, nexttowardf, nexttowardl") {
    return nexttoward(num(1), 2) == 1 + 0x1p-52 && nexttowardf(numf(1), 2) == 1 + 0x1p-23f &&
           nexttowardl(numl(1), 2) == 1 + 0x1p-112L;
}
CHECK("nan, nanf, nanl") { return isnan(nan(str(""))) && isnan(nanf(str(""))) && isnan(nanl(str(""))); }
CHECK("NAN, INFINITY") { return NAN != NAN && INFINITY > 1e30f && -INFINITY < -1e30f; }
CHECK("HUGE_VAL, HUGE_VALF, HUGE_VALL") {
    return exp(num(10000)) == HUGE_VAL && expf(numf(10000)) == HUGE_VALF && expl(numl(100000)) == HUGE_VALL;
}
CHECK("fpclassify, FP_NAN, FP_INFINITE, FP_ZERO, FP_SUBNORMAL, FP_NORMAL") {
    return fpclassify(num(NAN)) == FP_NAN && fpclassify(num(INFINITY)) == FP_INFINITE && fpclassify(num(0)) == FP_ZERO &&
           fpclassify(num(0x1p-1070)) == FP_SUBNORMAL && fpclassify(num(1)) == FP_NORMAL &&
           fpclassify(numf(0x1p-140f)) == FP_SUBNORMAL && fpclassify(numl(1)) == FP_NORMAL;
}
CHECK("isfinite, isinf, isnan, isnormal, signbit") {
    return isfinite(num(1)) && !isfinite(num(INFINITY)) && isinf(num(-INFINITY)) && !isinf(num(1)) && isnan(num(NAN)) &&
           !isnan(num(1)) && isnormal(num(1)) && !isnormal(num(0)) && signbit(num(-0.0)) && !signbit(num(0));
}
CHECK("isgreater, isgreaterequal, isless, islessequal, islessgreater, isunordered") {
    return isgreater(num(2), 1) && !isgreater(num(NAN), 1) && isgreaterequal(num(1), 1) && isless(num(1), 2) &&
           islessequal(num(1), 1) && islessgreater(num(1), 2) && !islessgreater(num(1), 1) && isunordered(num(NAN), 1);
}
CHECK("float_t, double_t") { return sizeof(float_t) >= sizeof(float) && sizeof(double_t) >= sizeof(double); }
CHECK("FP_ILOGB0, FP_ILOGBNAN") { return ilogb(num(0)) == FP_ILOGB0 && ilogb(num(NAN)) == FP_ILOGBNAN; }
CHECK("math_errhandling, MATH_ERRNO, MATH_ERREXCEPT") {
    return MATH_ERRNO == 1 && MATH_ERREXCEPT == 2 && (math_errhandling & 3);
}
