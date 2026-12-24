#include <complex.h>

CHECK("__STDC_VERSION_COMPLEX_H__") { return __STDC_VERSION_COMPLEX_H__ >= 202311L; }
