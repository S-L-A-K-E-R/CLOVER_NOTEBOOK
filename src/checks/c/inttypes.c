#include <inttypes.h>
#include <stdio.h>
#include <string.h>
#include <wchar.h>

/* Print a value with each conversion, then read it back with the matching one. */
#define PRINTS(macro, type, value, text) \
    (snprintf(buffer, sizeof buffer, "%" macro, (type)value), same(buffer, text))
#define READS(macro, type, text, value) \
    (memset(&input, 0, sizeof input), sscanf(str(text), "%" macro, (type *)&input) == 1 && *(type *)&input == (type)value)
static char buffer[40];
static union { intmax_t alignment; char bytes[16]; } input;

CHECK("PRId8, PRId16, PRId32, PRId64, PRIdLEAST8, PRIdLEAST16, PRIdLEAST32, PRIdLEAST64, PRIdFAST8, PRIdFAST16, PRIdFAST32, PRIdFAST64, PRIdMAX, PRIdPTR") {
    return PRINTS(PRId8, int8_t, -42, "-42") &&
           PRINTS(PRId16, int16_t, -42, "-42") &&
           PRINTS(PRId32, int32_t, -42, "-42") &&
           PRINTS(PRId64, int64_t, -42, "-42") &&
           PRINTS(PRIdLEAST8, int_least8_t, -42, "-42") &&
           PRINTS(PRIdLEAST16, int_least16_t, -42, "-42") &&
           PRINTS(PRIdLEAST32, int_least32_t, -42, "-42") &&
           PRINTS(PRIdLEAST64, int_least64_t, -42, "-42") &&
           PRINTS(PRIdFAST8, int_fast8_t, -42, "-42") &&
           PRINTS(PRIdFAST16, int_fast16_t, -42, "-42") &&
           PRINTS(PRIdFAST32, int_fast32_t, -42, "-42") &&
           PRINTS(PRIdFAST64, int_fast64_t, -42, "-42") &&
           PRINTS(PRIdMAX, intmax_t, -42, "-42") &&
           PRINTS(PRIdPTR, intptr_t, -42, "-42");
}
CHECK("PRIi8, PRIi16, PRIi32, PRIi64, PRIiLEAST8, PRIiLEAST16, PRIiLEAST32, PRIiLEAST64, PRIiFAST8, PRIiFAST16, PRIiFAST32, PRIiFAST64, PRIiMAX, PRIiPTR") {
    return PRINTS(PRIi8, int8_t, -42, "-42") &&
           PRINTS(PRIi16, int16_t, -42, "-42") &&
           PRINTS(PRIi32, int32_t, -42, "-42") &&
           PRINTS(PRIi64, int64_t, -42, "-42") &&
           PRINTS(PRIiLEAST8, int_least8_t, -42, "-42") &&
           PRINTS(PRIiLEAST16, int_least16_t, -42, "-42") &&
           PRINTS(PRIiLEAST32, int_least32_t, -42, "-42") &&
           PRINTS(PRIiLEAST64, int_least64_t, -42, "-42") &&
           PRINTS(PRIiFAST8, int_fast8_t, -42, "-42") &&
           PRINTS(PRIiFAST16, int_fast16_t, -42, "-42") &&
           PRINTS(PRIiFAST32, int_fast32_t, -42, "-42") &&
           PRINTS(PRIiFAST64, int_fast64_t, -42, "-42") &&
           PRINTS(PRIiMAX, intmax_t, -42, "-42") &&
           PRINTS(PRIiPTR, intptr_t, -42, "-42");
}
CHECK("PRIo8, PRIo16, PRIo32, PRIo64, PRIoLEAST8, PRIoLEAST16, PRIoLEAST32, PRIoLEAST64, PRIoFAST8, PRIoFAST16, PRIoFAST32, PRIoFAST64, PRIoMAX, PRIoPTR") {
    return PRINTS(PRIo8, uint8_t, 42, "52") &&
           PRINTS(PRIo16, uint16_t, 42, "52") &&
           PRINTS(PRIo32, uint32_t, 42, "52") &&
           PRINTS(PRIo64, uint64_t, 42, "52") &&
           PRINTS(PRIoLEAST8, uint_least8_t, 42, "52") &&
           PRINTS(PRIoLEAST16, uint_least16_t, 42, "52") &&
           PRINTS(PRIoLEAST32, uint_least32_t, 42, "52") &&
           PRINTS(PRIoLEAST64, uint_least64_t, 42, "52") &&
           PRINTS(PRIoFAST8, uint_fast8_t, 42, "52") &&
           PRINTS(PRIoFAST16, uint_fast16_t, 42, "52") &&
           PRINTS(PRIoFAST32, uint_fast32_t, 42, "52") &&
           PRINTS(PRIoFAST64, uint_fast64_t, 42, "52") &&
           PRINTS(PRIoMAX, uintmax_t, 42, "52") &&
           PRINTS(PRIoPTR, uintptr_t, 42, "52");
}
CHECK("PRIu8, PRIu16, PRIu32, PRIu64, PRIuLEAST8, PRIuLEAST16, PRIuLEAST32, PRIuLEAST64, PRIuFAST8, PRIuFAST16, PRIuFAST32, PRIuFAST64, PRIuMAX, PRIuPTR") {
    return PRINTS(PRIu8, uint8_t, 42, "42") &&
           PRINTS(PRIu16, uint16_t, 42, "42") &&
           PRINTS(PRIu32, uint32_t, 42, "42") &&
           PRINTS(PRIu64, uint64_t, 42, "42") &&
           PRINTS(PRIuLEAST8, uint_least8_t, 42, "42") &&
           PRINTS(PRIuLEAST16, uint_least16_t, 42, "42") &&
           PRINTS(PRIuLEAST32, uint_least32_t, 42, "42") &&
           PRINTS(PRIuLEAST64, uint_least64_t, 42, "42") &&
           PRINTS(PRIuFAST8, uint_fast8_t, 42, "42") &&
           PRINTS(PRIuFAST16, uint_fast16_t, 42, "42") &&
           PRINTS(PRIuFAST32, uint_fast32_t, 42, "42") &&
           PRINTS(PRIuFAST64, uint_fast64_t, 42, "42") &&
           PRINTS(PRIuMAX, uintmax_t, 42, "42") &&
           PRINTS(PRIuPTR, uintptr_t, 42, "42");
}
CHECK("PRIx8, PRIx16, PRIx32, PRIx64, PRIxLEAST8, PRIxLEAST16, PRIxLEAST32, PRIxLEAST64, PRIxFAST8, PRIxFAST16, PRIxFAST32, PRIxFAST64, PRIxMAX, PRIxPTR") {
    return PRINTS(PRIx8, uint8_t, 42, "2a") &&
           PRINTS(PRIx16, uint16_t, 42, "2a") &&
           PRINTS(PRIx32, uint32_t, 42, "2a") &&
           PRINTS(PRIx64, uint64_t, 42, "2a") &&
           PRINTS(PRIxLEAST8, uint_least8_t, 42, "2a") &&
           PRINTS(PRIxLEAST16, uint_least16_t, 42, "2a") &&
           PRINTS(PRIxLEAST32, uint_least32_t, 42, "2a") &&
           PRINTS(PRIxLEAST64, uint_least64_t, 42, "2a") &&
           PRINTS(PRIxFAST8, uint_fast8_t, 42, "2a") &&
           PRINTS(PRIxFAST16, uint_fast16_t, 42, "2a") &&
           PRINTS(PRIxFAST32, uint_fast32_t, 42, "2a") &&
           PRINTS(PRIxFAST64, uint_fast64_t, 42, "2a") &&
           PRINTS(PRIxMAX, uintmax_t, 42, "2a") &&
           PRINTS(PRIxPTR, uintptr_t, 42, "2a");
}
CHECK("PRIX8, PRIX16, PRIX32, PRIX64, PRIXLEAST8, PRIXLEAST16, PRIXLEAST32, PRIXLEAST64, PRIXFAST8, PRIXFAST16, PRIXFAST32, PRIXFAST64, PRIXMAX, PRIXPTR") {
    return PRINTS(PRIX8, uint8_t, 42, "2A") &&
           PRINTS(PRIX16, uint16_t, 42, "2A") &&
           PRINTS(PRIX32, uint32_t, 42, "2A") &&
           PRINTS(PRIX64, uint64_t, 42, "2A") &&
           PRINTS(PRIXLEAST8, uint_least8_t, 42, "2A") &&
           PRINTS(PRIXLEAST16, uint_least16_t, 42, "2A") &&
           PRINTS(PRIXLEAST32, uint_least32_t, 42, "2A") &&
           PRINTS(PRIXLEAST64, uint_least64_t, 42, "2A") &&
           PRINTS(PRIXFAST8, uint_fast8_t, 42, "2A") &&
           PRINTS(PRIXFAST16, uint_fast16_t, 42, "2A") &&
           PRINTS(PRIXFAST32, uint_fast32_t, 42, "2A") &&
           PRINTS(PRIXFAST64, uint_fast64_t, 42, "2A") &&
           PRINTS(PRIXMAX, uintmax_t, 42, "2A") &&
           PRINTS(PRIXPTR, uintptr_t, 42, "2A");
}
CHECK("SCNd8, SCNd16, SCNd32, SCNd64, SCNdLEAST8, SCNdLEAST16, SCNdLEAST32, SCNdLEAST64, SCNdFAST8, SCNdFAST16, SCNdFAST32, SCNdFAST64, SCNdMAX, SCNdPTR") {
    return READS(SCNd8, int8_t, "-42", -42) &&
           READS(SCNd16, int16_t, "-42", -42) &&
           READS(SCNd32, int32_t, "-42", -42) &&
           READS(SCNd64, int64_t, "-42", -42) &&
           READS(SCNdLEAST8, int_least8_t, "-42", -42) &&
           READS(SCNdLEAST16, int_least16_t, "-42", -42) &&
           READS(SCNdLEAST32, int_least32_t, "-42", -42) &&
           READS(SCNdLEAST64, int_least64_t, "-42", -42) &&
           READS(SCNdFAST8, int_fast8_t, "-42", -42) &&
           READS(SCNdFAST16, int_fast16_t, "-42", -42) &&
           READS(SCNdFAST32, int_fast32_t, "-42", -42) &&
           READS(SCNdFAST64, int_fast64_t, "-42", -42) &&
           READS(SCNdMAX, intmax_t, "-42", -42) &&
           READS(SCNdPTR, intptr_t, "-42", -42);
}
CHECK("SCNi8, SCNi16, SCNi32, SCNi64, SCNiLEAST8, SCNiLEAST16, SCNiLEAST32, SCNiLEAST64, SCNiFAST8, SCNiFAST16, SCNiFAST32, SCNiFAST64, SCNiMAX, SCNiPTR") {
    return READS(SCNi8, int8_t, "-42", -42) &&
           READS(SCNi16, int16_t, "-42", -42) &&
           READS(SCNi32, int32_t, "-42", -42) &&
           READS(SCNi64, int64_t, "-42", -42) &&
           READS(SCNiLEAST8, int_least8_t, "-42", -42) &&
           READS(SCNiLEAST16, int_least16_t, "-42", -42) &&
           READS(SCNiLEAST32, int_least32_t, "-42", -42) &&
           READS(SCNiLEAST64, int_least64_t, "-42", -42) &&
           READS(SCNiFAST8, int_fast8_t, "-42", -42) &&
           READS(SCNiFAST16, int_fast16_t, "-42", -42) &&
           READS(SCNiFAST32, int_fast32_t, "-42", -42) &&
           READS(SCNiFAST64, int_fast64_t, "-42", -42) &&
           READS(SCNiMAX, intmax_t, "-42", -42) &&
           READS(SCNiPTR, intptr_t, "-42", -42);
}
CHECK("SCNo8, SCNo16, SCNo32, SCNo64, SCNoLEAST8, SCNoLEAST16, SCNoLEAST32, SCNoLEAST64, SCNoFAST8, SCNoFAST16, SCNoFAST32, SCNoFAST64, SCNoMAX, SCNoPTR") {
    return READS(SCNo8, uint8_t, "52", 42) &&
           READS(SCNo16, uint16_t, "52", 42) &&
           READS(SCNo32, uint32_t, "52", 42) &&
           READS(SCNo64, uint64_t, "52", 42) &&
           READS(SCNoLEAST8, uint_least8_t, "52", 42) &&
           READS(SCNoLEAST16, uint_least16_t, "52", 42) &&
           READS(SCNoLEAST32, uint_least32_t, "52", 42) &&
           READS(SCNoLEAST64, uint_least64_t, "52", 42) &&
           READS(SCNoFAST8, uint_fast8_t, "52", 42) &&
           READS(SCNoFAST16, uint_fast16_t, "52", 42) &&
           READS(SCNoFAST32, uint_fast32_t, "52", 42) &&
           READS(SCNoFAST64, uint_fast64_t, "52", 42) &&
           READS(SCNoMAX, uintmax_t, "52", 42) &&
           READS(SCNoPTR, uintptr_t, "52", 42);
}
CHECK("SCNu8, SCNu16, SCNu32, SCNu64, SCNuLEAST8, SCNuLEAST16, SCNuLEAST32, SCNuLEAST64, SCNuFAST8, SCNuFAST16, SCNuFAST32, SCNuFAST64, SCNuMAX, SCNuPTR") {
    return READS(SCNu8, uint8_t, "42", 42) &&
           READS(SCNu16, uint16_t, "42", 42) &&
           READS(SCNu32, uint32_t, "42", 42) &&
           READS(SCNu64, uint64_t, "42", 42) &&
           READS(SCNuLEAST8, uint_least8_t, "42", 42) &&
           READS(SCNuLEAST16, uint_least16_t, "42", 42) &&
           READS(SCNuLEAST32, uint_least32_t, "42", 42) &&
           READS(SCNuLEAST64, uint_least64_t, "42", 42) &&
           READS(SCNuFAST8, uint_fast8_t, "42", 42) &&
           READS(SCNuFAST16, uint_fast16_t, "42", 42) &&
           READS(SCNuFAST32, uint_fast32_t, "42", 42) &&
           READS(SCNuFAST64, uint_fast64_t, "42", 42) &&
           READS(SCNuMAX, uintmax_t, "42", 42) &&
           READS(SCNuPTR, uintptr_t, "42", 42);
}
CHECK("SCNx8, SCNx16, SCNx32, SCNx64, SCNxLEAST8, SCNxLEAST16, SCNxLEAST32, SCNxLEAST64, SCNxFAST8, SCNxFAST16, SCNxFAST32, SCNxFAST64, SCNxMAX, SCNxPTR") {
    return READS(SCNx8, uint8_t, "2a", 42) &&
           READS(SCNx16, uint16_t, "2a", 42) &&
           READS(SCNx32, uint32_t, "2a", 42) &&
           READS(SCNx64, uint64_t, "2a", 42) &&
           READS(SCNxLEAST8, uint_least8_t, "2a", 42) &&
           READS(SCNxLEAST16, uint_least16_t, "2a", 42) &&
           READS(SCNxLEAST32, uint_least32_t, "2a", 42) &&
           READS(SCNxLEAST64, uint_least64_t, "2a", 42) &&
           READS(SCNxFAST8, uint_fast8_t, "2a", 42) &&
           READS(SCNxFAST16, uint_fast16_t, "2a", 42) &&
           READS(SCNxFAST32, uint_fast32_t, "2a", 42) &&
           READS(SCNxFAST64, uint_fast64_t, "2a", 42) &&
           READS(SCNxMAX, uintmax_t, "2a", 42) &&
           READS(SCNxPTR, uintptr_t, "2a", 42);
}
CHECK("imaxabs") { return imaxabs(whole(-9000000000)) == 9000000000; }
CHECK("imaxdiv, imaxdiv_t") {
    imaxdiv_t result = imaxdiv(whole(-17), 5);
    return result.quot == -3 && result.rem == -2;
}
CHECK("strtoimax") {
    char *end;
    return strtoimax(str("-9000000000z"), &end, 10) == -9000000000 && *end == 'z';
}
CHECK("strtoumax") { return strtoumax(str("ffffffffffffffff"), 0, 16) == UINTMAX_MAX; }
CHECK("wcstoimax") { return wcstoimax(L"-9000000000", 0, 10) == -9000000000; }
CHECK("wcstoumax") { return wcstoumax(L"ffffffffffffffff", 0, 16) == UINTMAX_MAX; }
