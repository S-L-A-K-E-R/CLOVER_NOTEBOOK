#include <fenv.h>
#pragma STDC FENV_ACCESS ON

CHECK("fenv_t, fegetenv, fesetenv") {
    fenv_t saved;
    return !fegetenv(&saved) && !fesetenv(&saved);
}
CHECK("FE_DFL_ENV") { return !fesetenv(FE_DFL_ENV); }
CHECK("feholdexcept, feupdateenv") {
    fenv_t saved;
    return !feholdexcept(&saved) && !feupdateenv(&saved);
}
CHECK("fexcept_t, fegetexceptflag, fesetexceptflag") {
    fexcept_t flags;
    return !fegetexceptflag(&flags, FE_ALL_EXCEPT) && !fesetexceptflag(&flags, FE_ALL_EXCEPT);
}
CHECK("feclearexcept, fetestexcept, FE_ALL_EXCEPT") {
    return !feclearexcept(FE_ALL_EXCEPT) && !fetestexcept(FE_ALL_EXCEPT);
}
CHECK("feraiseexcept") { return !feraiseexcept(0); }
CHECK("FE_DIVBYZERO, FE_INEXACT, FE_INVALID, FE_OVERFLOW, FE_UNDERFLOW") {
    int all = FE_DIVBYZERO | FE_INEXACT | FE_INVALID | FE_OVERFLOW | FE_UNDERFLOW;
    return !feclearexcept(all) && !feraiseexcept(all) && fetestexcept(all) == all;
}
CHECK("fegetround, FE_TONEAREST") { return fegetround() == FE_TONEAREST; }
CHECK("fesetround") { return !fesetround(FE_TONEAREST) && fesetround(1234); }
CHECK("FE_DOWNWARD, FE_TOWARDZERO, FE_UPWARD") {
    int works = !fesetround(FE_DOWNWARD) && !fesetround(FE_TOWARDZERO) && !fesetround(FE_UPWARD);
    fesetround(FE_TONEAREST);
    return works;
}
