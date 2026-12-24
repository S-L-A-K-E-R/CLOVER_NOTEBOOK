#include <float.h>

CHECK("FLT_IS_IEC_60559, DBL_IS_IEC_60559, LDBL_IS_IEC_60559") {
    return FLT_IS_IEC_60559 >= 1 && DBL_IS_IEC_60559 >= 1 && LDBL_IS_IEC_60559 >= 1;
}
CHECK("FLT_NORM_MAX, DBL_NORM_MAX, LDBL_NORM_MAX") {
    return FLT_NORM_MAX == FLT_MAX && DBL_NORM_MAX == DBL_MAX && LDBL_NORM_MAX == LDBL_MAX;
}
CHECK("FLT_SNAN, DBL_SNAN, LDBL_SNAN") {
    volatile float f = FLT_SNAN;
    volatile double d = DBL_SNAN;
    volatile long double l = LDBL_SNAN;
    return f != f && d != d && l != l && __builtin_issignaling(FLT_SNAN) && __builtin_issignaling(DBL_SNAN) &&
           __builtin_issignaling(LDBL_SNAN);
}
CHECK("INFINITY, NAN") {
    return INFINITY > FLT_MAX && NAN != NAN;
}
CHECK("__STDC_VERSION_FLOAT_H__") { return __STDC_VERSION_FLOAT_H__ >= 202311L; }
