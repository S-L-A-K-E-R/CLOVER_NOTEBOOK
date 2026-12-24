// Every name that C17 (Annex B) declares in each standard header, plus the C23
// names of the two newest headers. The library checks must cover all of them.
// `c23Names` has what C23 added to the older headers.
// A bracket pattern such as "sin[|f|l]" stands for sin, sinf and sinl.
const real = "[|f|l]";
const widths = "[8|16|32|64]";
const kinds =
  "[8|16|32|64|LEAST8|LEAST16|LEAST32|LEAST64|FAST8|FAST16|FAST32|FAST64|MAX|PTR]";
const sized = `${widths}_t least${widths}_t fast${widths}_t`.split(" ");
const float = "[FLT|DBL|LDBL]";
const bits = "[|_uc|_us|_ui|_ul|_ull]";
const each = (names: string, suffix: string) =>
  names
    .split(" ")
    .map((name) => name + suffix)
    .join(" ");

const patterns: Record<string, string> = {
  "assert.h": "assert NDEBUG static_assert",
  "complex.h":
    "complex I _Complex_I CMPLX[|F|L] " +
    each(
      "cacos casin catan ccos csin ctan cacosh casinh catanh ccosh csinh ctanh cexp clog cabs cpow csqrt carg cimag conj cproj creal",
      real,
    ),
  "ctype.h":
    "is[alnum|alpha|blank|cntrl|digit|graph|lower|print|punct|space|upper|xdigit] tolower toupper",
  "errno.h": "errno EDOM EILSEQ ERANGE",
  "fenv.h":
    "fenv_t fexcept_t FE_[DIVBYZERO|INEXACT|INVALID|OVERFLOW|UNDERFLOW|ALL_EXCEPT|DOWNWARD|TONEAREST|TOWARDZERO|UPWARD|DFL_ENV] feclearexcept fegetexceptflag feraiseexcept fesetexceptflag fetestexcept fegetround fesetround fegetenv feholdexcept fesetenv feupdateenv",
  "float.h": `FLT_ROUNDS FLT_EVAL_METHOD FLT_RADIX DECIMAL_DIG ${float}_[HAS_SUBNORM|MANT_DIG|DECIMAL_DIG|DIG|MIN_EXP|MIN_10_EXP|MAX_EXP|MAX_10_EXP|MAX|EPSILON|MIN|TRUE_MIN]`,
  "inttypes.h": `imaxdiv_t PRI[d|i|o|u|x|X]${kinds} SCN[d|i|o|u|x]${kinds} imaxabs imaxdiv strtoimax strtoumax wcstoimax wcstoumax`,
  "iso646.h": "and and_eq bitand bitor compl not not_eq or or_eq xor xor_eq",
  "limits.h":
    "CHAR_BIT MB_LEN_MAX [CHAR|SCHAR|SHRT|INT|LONG|LLONG]_[MIN|MAX] [UCHAR|USHRT|UINT|ULONG|ULLONG]_MAX",
  "locale.h":
    "struct~lconv NULL LC_[ALL|COLLATE|CTYPE|MONETARY|NUMERIC|TIME] setlocale localeconv",
  "math.h":
    "float_t double_t HUGE_VAL[|F|L] INFINITY NAN FP_[INFINITE|NAN|NORMAL|SUBNORMAL|ZERO|ILOGB0|ILOGBNAN] MATH_ERRNO MATH_ERREXCEPT math_errhandling fpclassify isfinite isinf isnan isnormal signbit isgreater isgreaterequal isless islessequal islessgreater isunordered " +
    each(
      "acos asin atan atan2 cos sin tan acosh asinh atanh cosh sinh tanh exp exp2 expm1 frexp ilogb ldexp log log10 log1p log2 logb modf scalbn scalbln cbrt fabs hypot pow sqrt erf erfc lgamma tgamma ceil floor nearbyint rint lrint llrint round lround llround trunc fmod remainder remquo copysign nan nextafter nexttoward fdim fmax fmin fma",
      real,
    ),
  "setjmp.h": "jmp_buf setjmp longjmp",
  "signal.h":
    "sig_atomic_t SIG_[DFL|ERR|IGN] SIG[ABRT|FPE|ILL|INT|SEGV|TERM] signal raise",
  "stdalign.h": "alignas alignof __alignas_is_defined __alignof_is_defined",
  "stdarg.h": "va_list va_arg va_copy va_end va_start",
  "stdatomic.h":
    "ATOMIC_[BOOL|CHAR|CHAR16_T|CHAR32_T|WCHAR_T|SHORT|INT|LONG|LLONG|POINTER]_LOCK_FREE ATOMIC_FLAG_INIT ATOMIC_VAR_INIT memory_order[|_relaxed|_consume|_acquire|_release|_acq_rel|_seq_cst] atomic_flag atomic_init kill_dependency atomic_thread_fence atomic_signal_fence atomic_is_lock_free atomic_[store|load|exchange|compare_exchange_strong|compare_exchange_weak|fetch_add|fetch_sub|fetch_or|fetch_xor|fetch_and|flag_test_and_set|flag_clear][|_explicit] atomic_[bool|char|schar|uchar|short|ushort|int|uint|long|ulong|llong|ullong|char16_t|char32_t|wchar_t|intptr_t|uintptr_t|size_t|ptrdiff_t|intmax_t|uintmax_t] atomic_[int|uint]_[least|fast][8|16|32|64]_t",
  "stdbit.h": `__STDC_ENDIAN_[LITTLE|BIG|NATIVE]__ stdc_[leading|trailing]_[zeros|ones]${bits} stdc_first_[leading|trailing]_[zero|one]${bits} stdc_count_[zeros|ones]${bits} stdc_[has_single_bit|bit_width|bit_floor|bit_ceil]${bits}`,
  "stdbool.h": "bool true false __bool_true_false_are_defined",
  "stdckdint.h": "ckd_[add|sub|mul]",
  "stddef.h": "ptrdiff_t size_t max_align_t wchar_t NULL offsetof",
  "stdint.h": `[int|uint]${sized[0]} [int|uint]_${sized[1]} [int|uint]_${sized[2]} [int|uint][ptr|max]_t INT[|_LEAST|_FAST]${widths}_[MIN|MAX] UINT[|_LEAST|_FAST]${widths}_MAX INT[PTR|MAX]_[MIN|MAX] UINT[PTR|MAX]_MAX [PTRDIFF|SIG_ATOMIC|WCHAR|WINT]_[MIN|MAX] SIZE_MAX [INT|UINT][8|16|32|64|MAX]_C`,
  "stdio.h":
    "size_t FILE fpos_t NULL _IO[FBF|LBF|NBF] BUFSIZ EOF FOPEN_MAX FILENAME_MAX L_tmpnam SEEK_[CUR|END|SET] TMP_MAX stderr stdin stdout remove rename tmpfile tmpnam fclose fflush fopen freopen setbuf setvbuf [|f|s|sn|v|vf|vs|vsn]printf [|f|s|v|vf|vs]scanf fgetc fgets fputc fputs getc getchar putc putchar puts ungetc fread fwrite fgetpos fseek fsetpos ftell rewind clearerr feof ferror perror",
  "stdlib.h":
    "size_t wchar_t [|l|ll]div_t NULL EXIT_FAILURE EXIT_SUCCESS RAND_MAX MB_CUR_MAX ato[f|i|l|ll] strto[d|f|ld|l|ll|ul|ull] rand srand aligned_alloc calloc free malloc realloc abort atexit at_quick_exit exit _Exit getenv quick_exit system bsearch qsort [|l|ll]abs [|l|ll]div mblen mbtowc wctomb mbstowcs wcstombs",
  "stdnoreturn.h": "noreturn",
  "string.h":
    "size_t NULL mem[cpy|move|cmp|chr|set] str[cpy|ncpy|cat|ncat|cmp|coll|ncmp|xfrm|chr|cspn|pbrk|rchr|spn|str|tok|error|len]",
  "tgmath.h":
    "acos asin atan acosh asinh atanh cos sin tan cosh sinh tanh exp log pow sqrt fabs atan2 cbrt ceil copysign erf erfc exp2 expm1 fdim floor fma fmax fmin fmod frexp hypot ilogb ldexp lgamma llrint llround log10 log1p log2 logb lrint lround nearbyint nextafter nexttoward remainder remquo rint round scalbn scalbln tgamma trunc carg cimag conj cproj creal",
  "threads.h":
    "thread_local ONCE_FLAG_INIT TSS_DTOR_ITERATIONS cnd_t thrd_t tss_t mtx_t tss_dtor_t thrd_start_t once_flag mtx_[plain|recursive|timed] thrd_[timedout|success|busy|error|nomem] call_once cnd_[broadcast|destroy|init|signal|timedwait|wait] mtx_[destroy|init|lock|timedlock|trylock|unlock] thrd_[create|current|detach|equal|exit|join|sleep|yield] tss_[create|delete|get|set]",
  "time.h":
    "NULL CLOCKS_PER_SEC TIME_UTC size_t clock_t time_t struct~timespec struct~tm clock difftime mktime time timespec_get asctime ctime gmtime localtime strftime",
  "uchar.h": "mbstate_t size_t char16_t char32_t mbrtoc[16|32] c[16|32]rtomb",
  "wchar.h":
    "wchar_t size_t mbstate_t wint_t struct~tm NULL WCHAR_[MIN|MAX] WEOF [|f|s|v|vf|vs]wprintf [|f|s|v|vf|vs]wscanf fgetwc fgetws fputwc fputws fwide getwc getwchar putwc putwchar ungetwc wcsto[d|f|ld|l|ll|ul|ull] wcs[cpy|ncpy|cat|ncat|cmp|coll|ncmp|xfrm|chr|cspn|pbrk|rchr|spn|str|tok|len] wmem[cpy|move|cmp|chr|set] wcsftime btowc wctob mbsinit mbrlen mbrtowc wcrtomb mbsrtowcs wcsrtombs",
  "wctype.h":
    "wint_t wctrans_t wctype_t WEOF isw[alnum|alpha|blank|cntrl|digit|graph|lower|print|punct|space|upper|xdigit] iswctype wctype towlower towupper towctrans wctrans",
};

function expand(pattern: string): string[] {
  const match = /^(.*?)\[(.*?)\](.*)$/.exec(pattern);
  if (!match) return [pattern.replaceAll("~", " ")];
  const [, before, choices, after] = match;
  return choices
    .split("|")
    .flatMap((choice) => expand(before + choice + after));
}
const namesOf = (lists: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(lists).map(([header, text]) => [
      header,
      text.split(" ").filter(Boolean).flatMap(expand),
    ]),
  );
export const isoNames = namesOf(patterns);

// "strtol: 0b" is about one part of what strtol does.
const addedInC23: Record<string, string> = {
  "assert.h": "assert:~commas",
  "complex.h": "",
  "fenv.h": "femode_t FE_DFL_MODE fe[get|set]mode fesetexcept fetestexceptflag",
  "float.h": "[FLT|DBL|LDBL]_[IS_IEC_60559|NORM_MAX|SNAN] INFINITY NAN",
  "inttypes.h": `[PRIb|PRIB|SCNb]${kinds} strtoimax:~0b strtoumax:~0b`,
  "limits.h":
    "[BOOL|CHAR|SCHAR|UCHAR|SHRT|USHRT|INT|UINT|LONG|ULONG|LLONG|ULLONG]_WIDTH BITINT_MAXWIDTH",
  "math.h":
    "acospi[|f|l] asinpi[|f|l] atanpi[|f|l] atan2pi[|f|l] cospi[|f|l] sinpi[|f|l] tanpi[|f|l] exp10[|f|l] exp10m1[|f|l] exp2m1[|f|l] log10p1[|f|l] log2p1[|f|l] logp1[|f|l] compoundn[|f|l] pown[|f|l] powr[|f|l] rootn[|f|l] rsqrt[|f|l] roundeven[|f|l] fromfp[|f|l] fromfpx[|f|l] ufromfp[|f|l] ufromfpx[|f|l] fmaximum[|f|l] fminimum[|f|l] fmaximum_mag[|f|l] fminimum_mag[|f|l] fmaximum_num[|f|l] fminimum_num[|f|l] fmaximum_mag_num[|f|l] fminimum_mag_num[|f|l] nextup[|f|l] nextdown[|f|l] llogb[|f|l] canonicalize[|f|l] [f|d][add|sub|mul|div|fma|sqrt]l f[add|sub|mul|div|fma|sqrt] is[canonical|signaling|subnormal|zero|eqsig] FP_INT_[UPWARD|DOWNWARD|TOWARDZERO|TONEARESTFROMZERO|TONEAREST] FP_LLOGB[0|NAN]",
  "setjmp.h": "",
  "stdarg.h": "va_start:~one~argument",
  "stdatomic.h": "atomic_char8_t ATOMIC_CHAR8_T_LOCK_FREE",
  "stdbit.h": "",
  "stdckdint.h": "",
  "stddef.h": "nullptr_t unreachable",
  "stdint.h": `[INT|UINT][|_LEAST|_FAST]${widths}_WIDTH [INTPTR|UINTPTR|INTMAX|UINTMAX|PTRDIFF|SIG_ATOMIC|SIZE|WCHAR|WINT]_WIDTH`,
  "stdio.h":
    "printf:~%b~%B printf:~%wN~%wfN scanf:~%b,~and~0b~with~%i scanf:~%wN~%wfN _PRINTF_NAN_LEN_MAX",
  "stdlib.h":
    "call_once once_flag ONCE_FLAG_INIT free[_sized|_aligned_sized] memalignment strfrom[d|f|l] strtol:~0b bsearch:~keeps~const",
  "string.h":
    "memccpy memset_explicit strdup strndup [strchr|strrchr|strpbrk|strstr|memchr]:~keeps~const",
  "tgmath.h": "sqrt:~bit-precise~integers conj:~real~argument",
  "time.h": "timegm gmtime_r localtime_r timespec_getres strftime:~%OB~%Ob",
  "uchar.h": "char8_t mbrtoc8 c8rtomb",
  "wchar.h":
    "wcstol:~0b wprintf:~%b wscanf:~%b [wcschr|wcsrchr|wcspbrk|wcsstr|wmemchr]:~keeps~const",
};
export const c23Names = namesOf(addedInC23);
for (const [header, names] of Object.entries(c23Names))
  names.push(`__STDC_VERSION_${header.slice(0, -2).toUpperCase()}_H__`);
