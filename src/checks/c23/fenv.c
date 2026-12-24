#include <fenv.h>

CHECK("femode_t, FE_DFL_MODE, fegetmode, fesetmode") {
    femode_t modes;
    return !fegetmode(&modes) && !fesetmode(FE_DFL_MODE) && !fesetmode(&modes);
}
CHECK("fesetexcept, fetestexceptflag") {
    fexcept_t flags;
    return !fesetexcept(0) && !fegetexceptflag(&flags, 0) && !fetestexceptflag(&flags, 0);
}
CHECK("__STDC_VERSION_FENV_H__") { return __STDC_VERSION_FENV_H__ >= 202311L; }
