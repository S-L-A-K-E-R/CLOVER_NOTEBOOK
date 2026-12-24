#include <inttypes.h>
#include <stdio.h>
#include <string.h>

/* Print 5 with a macro, and read it again. */
#define PRINTS(format, type, expected) \
    (snprintf(text, sizeof text, "%#" format, (type)whole(5)) == 5 && !strcmp(text, expected))
#define READS(format, type) reads_##type("%" format)
#define READER(type) \
    static int reads_##type(const char *format) { \
        type value = 0; \
        return sscanf(str("101"), format, &value) == 1 && value == 5; \
    }
READER(uint8_t)
READER(uint16_t)
READER(uint32_t)
READER(uint64_t)
READER(uint_least8_t)
READER(uint_least16_t)
READER(uint_least32_t)
READER(uint_least64_t)
READER(uint_fast8_t)
READER(uint_fast16_t)
READER(uint_fast32_t)
READER(uint_fast64_t)
READER(uintmax_t)
READER(uintptr_t)

CHECK("PRIb8, PRIb16, PRIb32, PRIb64, PRIbLEAST8, PRIbLEAST16, PRIbLEAST32, PRIbLEAST64, PRIbFAST8, PRIbFAST16, PRIbFAST32, PRIbFAST64, PRIbMAX, PRIbPTR") {
    char text[20];
    return PRINTS(PRIb8, uint8_t, "0b101") &&
           PRINTS(PRIb16, uint16_t, "0b101") &&
           PRINTS(PRIb32, uint32_t, "0b101") &&
           PRINTS(PRIb64, uint64_t, "0b101") &&
           PRINTS(PRIbLEAST8, uint_least8_t, "0b101") &&
           PRINTS(PRIbLEAST16, uint_least16_t, "0b101") &&
           PRINTS(PRIbLEAST32, uint_least32_t, "0b101") &&
           PRINTS(PRIbLEAST64, uint_least64_t, "0b101") &&
           PRINTS(PRIbFAST8, uint_fast8_t, "0b101") &&
           PRINTS(PRIbFAST16, uint_fast16_t, "0b101") &&
           PRINTS(PRIbFAST32, uint_fast32_t, "0b101") &&
           PRINTS(PRIbFAST64, uint_fast64_t, "0b101") &&
           PRINTS(PRIbMAX, uintmax_t, "0b101") &&
           PRINTS(PRIbPTR, uintptr_t, "0b101");
}
CHECK("PRIB8, PRIB16, PRIB32, PRIB64, PRIBLEAST8, PRIBLEAST16, PRIBLEAST32, PRIBLEAST64, PRIBFAST8, PRIBFAST16, PRIBFAST32, PRIBFAST64, PRIBMAX, PRIBPTR") {
    char text[20];
    return PRINTS(PRIB8, uint8_t, "0B101") &&
           PRINTS(PRIB16, uint16_t, "0B101") &&
           PRINTS(PRIB32, uint32_t, "0B101") &&
           PRINTS(PRIB64, uint64_t, "0B101") &&
           PRINTS(PRIBLEAST8, uint_least8_t, "0B101") &&
           PRINTS(PRIBLEAST16, uint_least16_t, "0B101") &&
           PRINTS(PRIBLEAST32, uint_least32_t, "0B101") &&
           PRINTS(PRIBLEAST64, uint_least64_t, "0B101") &&
           PRINTS(PRIBFAST8, uint_fast8_t, "0B101") &&
           PRINTS(PRIBFAST16, uint_fast16_t, "0B101") &&
           PRINTS(PRIBFAST32, uint_fast32_t, "0B101") &&
           PRINTS(PRIBFAST64, uint_fast64_t, "0B101") &&
           PRINTS(PRIBMAX, uintmax_t, "0B101") &&
           PRINTS(PRIBPTR, uintptr_t, "0B101");
}
CHECK("SCNb8, SCNb16, SCNb32, SCNb64, SCNbLEAST8, SCNbLEAST16, SCNbLEAST32, SCNbLEAST64, SCNbFAST8, SCNbFAST16, SCNbFAST32, SCNbFAST64, SCNbMAX, SCNbPTR") {
    return READS(SCNb8, uint8_t) &&
           READS(SCNb16, uint16_t) &&
           READS(SCNb32, uint32_t) &&
           READS(SCNb64, uint64_t) &&
           READS(SCNbLEAST8, uint_least8_t) &&
           READS(SCNbLEAST16, uint_least16_t) &&
           READS(SCNbLEAST32, uint_least32_t) &&
           READS(SCNbLEAST64, uint_least64_t) &&
           READS(SCNbFAST8, uint_fast8_t) &&
           READS(SCNbFAST16, uint_fast16_t) &&
           READS(SCNbFAST32, uint_fast32_t) &&
           READS(SCNbFAST64, uint_fast64_t) &&
           READS(SCNbMAX, uintmax_t) &&
           READS(SCNbPTR, uintptr_t);
}
CHECK("strtoimax: 0b") { return strtoimax(str("-0b11"), NULL, 0) == -3; }
CHECK("strtoumax: 0b") { return strtoumax(str("0B11"), NULL, 2) == 3; }
CHECK("__STDC_VERSION_INTTYPES_H__") { return __STDC_VERSION_INTTYPES_H__ >= 202311L; }
