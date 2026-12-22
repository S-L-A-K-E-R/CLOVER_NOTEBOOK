#include <complex.h>

/* Compare the double, float and long double versions with one expected value. */
static int close(double complex value, double re, double im) { return near(creal(value), re) && near(cimag(value), im); }
#define ONE(fn, re, im) \
    (close(fn(CMPLX(num(0.5), num(0.25))), re, im) && close(fn##f(CMPLXF(numf(0.5f), numf(0.25f))), re, im) && \
     close(fn##l(CMPLXL(numl(0.5L), numl(0.25L))), re, im))

CHECK("cacos, cacosf, cacosl") { return ONE(cacos, 1.069187473519396, -0.28139605624529274); }
CHECK("casin, casinf, casinl") { return ONE(casin, 0.5016088532755008, 0.28139605624529274); }
CHECK("catan, catanf, catanl") { return ONE(catan, 0.4842544903299662, 0.20058661813123432); }
CHECK("ccos, ccosf, ccosl") { return ONE(ccos, 0.9051501505596068, -0.12110879604381165); }
CHECK("csin, csinf, csinl") { return ONE(csin, 0.494485780933195, 0.22168816414957482); }
CHECK("ctan, ctanf, ctanl") { return ONE(ctan, 0.504500702698564, 0.31242069250258875); }
CHECK("cacosh, cacoshf, cacoshl") { return ONE(cacosh, 0.28139605624529274, 1.069187473519396); }
CHECK("casinh, casinhf, casinhl") { return ONE(casinh, 0.4926756834207706, 0.2243284526346675); }
CHECK("catanh, catanhf, catanhl") { return ONE(catanh, 0.5003700000525311, 0.3143981432077165); }
CHECK("ccosh, ccoshf, ccoshl") { return ONE(ccosh, 1.0925708047319176, 0.12892104172809826); }
CHECK("csinh, csinhf, csinhl") { return ONE(csinh, 0.504895714387995, 0.2789791283502615); }
CHECK("ctanh, ctanhf, ctanhl") { return ONE(ctanh, 0.4854872810241353, 0.19805544995134958); }
CHECK("cexp, cexpf, cexpl") { return ONE(cexp, 1.5974665191199127, 0.4079001700783598); }
CHECK("clog, clogf, clogl") { return ONE(clog, -0.5815754049028404, 0.4636476090008061); }
CHECK("csqrt, csqrtf, csqrtl") { return ONE(csqrt, 0.7276733451126774, 0.17178037486125622); }
CHECK("cpow, cpowf, cpowl") {
    return close(cpow(CMPLX(num(1), 2), 2), -3, 4) && close(cpowf(CMPLXF(numf(1), 2), 2), -3, 4) &&
           close(cpowl(CMPLXL(numl(1), 2), 2), -3, 4);
}
CHECK("cabs, cabsf, cabsl") {
    return near(cabs(CMPLX(num(3), 4)), 5) && near(cabsf(CMPLXF(numf(3), 4)), 5) && near(cabsl(CMPLXL(numl(3), 4)), 5);
}
CHECK("carg, cargf, cargl") {
    double want = 2.356194490192345;
    return near(carg(CMPLX(num(-1), 1)), want) && near(cargf(CMPLXF(numf(-1), 1)), want) &&
           near(cargl(CMPLXL(numl(-1), 1)), want);
}
CHECK("creal, crealf, creall, cimag, cimagf, cimagl") {
    return creal(CMPLX(num(3), 4)) == 3 && crealf(CMPLXF(numf(3), 4)) == 3 && creall(CMPLXL(numl(3), 4)) == 3 &&
           cimag(CMPLX(num(3), 4)) == 4 && cimagf(CMPLXF(numf(3), 4)) == 4 && cimagl(CMPLXL(numl(3), 4)) == 4;
}
CHECK("conj, conjf, conjl") { return ONE(conj, 0.5, -0.25); }
CHECK("cproj, cprojf, cprojl") {
    return ONE(cproj, 0.5, 0.25) && creal(cproj(CMPLX(num(-__builtin_inf()), 1))) == __builtin_inf();
}
CHECK("complex, I, _Complex_I") {
    double complex value = num(1) + num(2) * I;
    value *= 3 + _Complex_I;
    return close(value, 1, 7);
}
CHECK("CMPLX, CMPLXF, CMPLXL") {
    return close(CMPLX(num(1), 2), 1, 2) && close(CMPLXF(numf(1), 2), 1, 2) && close(CMPLXL(numl(1), 2), 1, 2);
}
