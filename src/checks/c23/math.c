#include <float.h>
#include <math.h>

/* Try the version of a function for each type of floating-point number. */
#define ONE(fn, x, result) \
    (near(fn(num(x)), result) && near(fn##f(numf(x)), result) && near((double)fn##l(numl(x)), result))
#define TWO(fn, x, y, result) \
    (near(fn(num(x), num(y)), result) && near(fn##f(numf(x), numf(y)), result) && \
     near((double)fn##l(numl(x), numl(y)), result))
#define POWER(fn, x, n, result) \
    (near(fn(num(x), whole(n)), result) && near(fn##f(numf(x), whole(n)), result) && \
     near((double)fn##l(numl(x), whole(n)), result))
#define ROUND(fn, x, how, width, result) \
    (fn(num(x), how, width) == (result) && fn##f(numf(x), how, width) == (result) && fn##l(numl(x), how, width) == (result))

CHECK("acospi, acospif, acospil") { return ONE(acospi, 0, 0.5); }
CHECK("asinpi, asinpif, asinpil") { return ONE(asinpi, 1, 0.5); }
CHECK("atanpi, atanpif, atanpil") { return ONE(atanpi, 1, 0.25); }
CHECK("cospi, cospif, cospil") { return ONE(cospi, 1, -1); }
CHECK("sinpi, sinpif, sinpil") { return ONE(sinpi, 0.5, 1); }
CHECK("tanpi, tanpif, tanpil") { return ONE(tanpi, 0.25, 1); }
CHECK("exp10, exp10f, exp10l") { return ONE(exp10, 3, 1000); }
CHECK("exp10m1, exp10m1f, exp10m1l") { return ONE(exp10m1, 2, 99); }
CHECK("exp2m1, exp2m1f, exp2m1l") { return ONE(exp2m1, 3, 7); }
CHECK("log10p1, log10p1f, log10p1l") { return ONE(log10p1, 99, 2); }
CHECK("log2p1, log2p1f, log2p1l") { return ONE(log2p1, 7, 3); }
CHECK("logp1, logp1f, logp1l") { return ONE(logp1, 1, 0.69314718056); }
CHECK("rsqrt, rsqrtf, rsqrtl") { return ONE(rsqrt, 4, 0.5); }
CHECK("atan2pi, atan2pif, atan2pil") { return TWO(atan2pi, 1, -1, 0.75); }
CHECK("powr, powrf, powrl") { return TWO(powr, 4, 0.5, 2); }
CHECK("compoundn, compoundnf, compoundnl") { return POWER(compoundn, 0.5, 2, 2.25); }
CHECK("pown, pownf, pownl") { return POWER(pown, -2, 3, -8); }
CHECK("rootn, rootnf, rootnl") { return POWER(rootn, -8, 3, -2); }
CHECK("roundeven, roundevenf, roundevenl") { return ONE(roundeven, 2.5, 2) && ONE(roundeven, 3.5, 4); }
CHECK("fromfp, fromfpf, fromfpl, fromfpx, fromfpxf, fromfpxl") {
    return ROUND(fromfp, -2.5, FP_INT_TOWARDZERO, 8, -2) && isnan(fromfp(num(300), FP_INT_TONEAREST, 8)) &&
           ROUND(fromfpx, -2.5, FP_INT_DOWNWARD, 8, -3);
}
CHECK("ufromfp, ufromfpf, ufromfpl, ufromfpx, ufromfpxf, ufromfpxl") {
    return ROUND(ufromfp, 2.5, FP_INT_UPWARD, 8, 3) && isnan(ufromfp(num(-3), FP_INT_TONEAREST, 8)) &&
           ROUND(ufromfpx, 2.5, FP_INT_TONEARESTFROMZERO, 8, 3);
}
CHECK("FP_INT_UPWARD, FP_INT_DOWNWARD, FP_INT_TOWARDZERO, FP_INT_TONEARESTFROMZERO, FP_INT_TONEAREST") {
    double x = num(-2.5);
    return fromfp(x, FP_INT_UPWARD, 8) == -2 && fromfp(x, FP_INT_DOWNWARD, 8) == -3 && fromfp(x, FP_INT_TOWARDZERO, 8) == -2 &&
           fromfp(x, FP_INT_TONEARESTFROMZERO, 8) == -3 && fromfp(x, FP_INT_TONEAREST, 8) == -2;
}
CHECK("fmaximum, fmaximumf, fmaximuml") { return TWO(fmaximum, 1, 2, 2) && isnan(fmaximum(num(NAN), 1)); }
CHECK("fminimum, fminimumf, fminimuml") { return TWO(fminimum, 1, 2, 1) && isnan(fminimum(1, num(NAN))); }
// Clang has code of its own for these, which was wrong for two NaNs.
CHECK("fmaximum_num, fmaximum_numf, fmaximum_numl") {
    return TWO(fmaximum_num, NAN, 1, 1) && !issignaling(fmaximum_num(num(NAN), num(DBL_SNAN))) &&
           !issignaling(fmaximum_numf(numf(NAN), numf(FLT_SNAN))) && !issignaling(fmaximum_numl(numl(NAN), numl(LDBL_SNAN)));
}
CHECK("fminimum_num, fminimum_numf, fminimum_numl") {
    return TWO(fminimum_num, 1, NAN, 1) && !issignaling(fminimum_num(num(NAN), num(DBL_SNAN))) &&
           !issignaling(fminimum_numf(numf(NAN), numf(FLT_SNAN))) && !issignaling(fminimum_numl(numl(NAN), numl(LDBL_SNAN)));
}
CHECK("fmaximum_mag, fmaximum_magf, fmaximum_magl") { return TWO(fmaximum_mag, -3, 2, -3); }
CHECK("fminimum_mag, fminimum_magf, fminimum_magl") { return TWO(fminimum_mag, -3, 2, 2); }
CHECK("fmaximum_mag_num, fmaximum_mag_numf, fmaximum_mag_numl") { return TWO(fmaximum_mag_num, NAN, -3, -3); }
CHECK("fminimum_mag_num, fminimum_mag_numf, fminimum_mag_numl") { return TWO(fminimum_mag_num, -3, NAN, -3); }
CHECK("nextup, nextupf, nextupl") {
    return nextup(num(1)) == 1 + DBL_EPSILON && nextupf(numf(1)) == 1 + FLT_EPSILON && nextupl(numl(1)) == 1 + LDBL_EPSILON;
}
CHECK("nextdown, nextdownf, nextdownl") {
    return nextdown(num(1 + DBL_EPSILON)) == 1 && nextdownf(numf(1 + FLT_EPSILON)) == 1 && nextdownl(numl(1 + LDBL_EPSILON)) == 1;
}
CHECK("llogb, llogbf, llogbl, FP_LLOGB0, FP_LLOGBNAN") {
    return llogb(num(1024)) == 10 && llogbf(numf(0)) == FP_LLOGB0 && llogbl(numl(NAN)) == FP_LLOGBNAN;
}
CHECK("canonicalize, canonicalizef, canonicalizel") {
    double d = num(1), to = 0;
    float f = numf(2), to_f = 0;
    long double l = numl(3), to_l = 0;
    return !canonicalize(&to, &d) && to == 1 && !canonicalizef(&to_f, &f) && to_f == 2 && !canonicalizel(&to_l, &l) && to_l == 3;
}
/* The exact sum is just above halfway between two floats: only rounding once gives the upper one. */
CHECK("fadd, faddl, daddl") {
    double x = num(1 + 0x1p-24);
    return (float)(x + 0x1p-60) == 1 && fadd(x, num(0x1p-60)) == 1 + FLT_EPSILON && faddl(numl(1), 2) == 3 && daddl(numl(1), 2) == 3;
}
CHECK("fsub, fsubl, dsubl") { return fsub(num(3), 1) == 2 && fsubl(numl(3), 1) == 2 && dsubl(numl(3), 1) == 2; }
CHECK("fmul, fmull, dmull") { return fmul(num(3), 2) == 6 && fmull(numl(3), 2) == 6 && dmull(numl(3), 2) == 6; }
CHECK("fdiv, fdivl, ddivl") { return fdiv(num(3), 2) == 1.5f && fdivl(numl(3), 2) == 1.5f && ddivl(numl(3), 2) == 1.5; }
CHECK("ffma, ffmal, dfmal") { return ffma(num(2), 3, 4) == 10 && ffmal(numl(2), 3, 4) == 10 && dfmal(numl(2), 3, 4) == 10; }
CHECK("fsqrt, fsqrtl, dsqrtl") { return fsqrt(num(4)) == 2 && fsqrtl(numl(9)) == 3 && dsqrtl(numl(16)) == 4; }
CHECK("iscanonical, issignaling, issubnormal, iszero") {
    return iscanonical(num(1)) && !issignaling(num(NAN)) && issignaling(DBL_SNAN) && issubnormal(num(DBL_TRUE_MIN)) && !issubnormal(num(1)) &&
           iszero(num(-0.0)) && !iszero(num(1));
}
CHECK("iseqsig") { return iseqsig(num(1), 1.0) && !iseqsig(num(1), 2.0); }
CHECK("__STDC_VERSION_MATH_H__") { return __STDC_VERSION_MATH_H__ >= 202311L; }
