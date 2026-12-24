#include <setjmp.h>

CHECK("__STDC_VERSION_SETJMP_H__") { return __STDC_VERSION_SETJMP_H__ >= 202311L; }
