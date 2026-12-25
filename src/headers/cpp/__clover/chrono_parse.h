// std::chrono::parse and from_stream of C++20, written for Clover Notebook.
// https://en.cppreference.com/w/cpp/chrono/parse
#pragma once
#include <chrono>
#include <istream>
#include <string>

#pragma GCC system_header

#if _LIBCPP_STD_VER >= 20

_LIBCPP_PUSH_MACROS
#include <__undef_macros>

_LIBCPP_BEGIN_NAMESPACE_STD
namespace chrono {

// What a text said. A field that it didn't mention is __none.
struct __clover_moment {
  static constexpr int __none = -2147483647;
  int __year = __none, __century = __none, __short_year = __none;
  int __iso_year = __none, __short_iso_year = __none, __iso_week = __none;
  int __month = __none, __day = __none, __day_of_year = __none;
  int __sunday_week = __none, __monday_week = __none, __weekday = __none;
  int __hour = __none, __hour12 = __none, __afternoon = __none;
  int __minute = __none, __second = __none, __offset = __none;
  // The decimals of the second, as a whole number of __places digits.
  long long __decimals = 0;
  int __places = 0;

  static bool __has(int __value) { return __value != __none; }

  // Two parts of a text may say the same, but not something different.
  static bool __agree(int &__field, int __value) {
    if (!__has(__field)) __field = __value;
    return __field == __value;
  }

  bool __use(sys_days __date) {
    const year_month_day __parts{__date};
    return __agree(__year, int(__parts.year())) && __agree(__month, unsigned(__parts.month())) &&
           __agree(__day, unsigned(__parts.day())) && __agree(__weekday, weekday{__date}.c_encoding());
  }

  static int __full(int __two_digits) { return __two_digits + (__two_digits < 69 ? 2000 : 1900); }

  // Works out the year, the day and the hour from everything that was said.
  bool __complete() {
    if (__has(__short_year)) {
      const int __base = __has(__century) ? __century * 100
                         : __has(__year)  ? __year - (__year % 100 + 100) % 100
                                          : __full(__short_year) - __short_year;
      if (!__agree(__year, __base + __short_year)) return false;
    }
    if (__has(__century) && __has(__year) && (__year - (__year % 100 + 100) % 100) / 100 != __century) return false;
    if (__has(__short_iso_year)) {
      const int __base = __has(__iso_year) ? __iso_year - (__iso_year % 100 + 100) % 100
                                           : __full(__short_iso_year) - __short_iso_year;
      if (!__agree(__iso_year, __base + __short_iso_year)) return false;
    }
    if (__has(__year) && !year{__year}.ok()) return false;
    if (__has(__year) && __has(__month) && __has(__day)) {
      const year_month_day __date{year{__year}, month(__month), day(__day)};
      if (!__date.ok() || !__use(__date)) return false;
    }
    if (__has(__year) && __has(__day_of_year)) {
      const sys_days __date = sys_days{year{__year} / January / 1} + days{__day_of_year - 1};
      if (!__use(__date)) return false;
    }
    if (__has(__iso_year) && __has(__iso_week) && __has(__weekday)) {
      // The first week is the one with the fourth of January.
      const sys_days __fourth{year{__iso_year} / January / 4};
      const sys_days __monday = __fourth - (weekday{__fourth} - Monday);
      const sys_days __date = __monday + weeks{__iso_week - 1} + (weekday(__weekday) - Monday);
      const sys_days __thursday = __date - (weekday{__date} - Monday) + days{3};
      if (int(year_month_day{__thursday}.year()) != __iso_year || !__use(__date)) return false;
    }
    const sys_days __first{year{__has(__year) ? __year : 1970} / January / 1};
    const auto __in_week = [&](int __week, weekday __start) {
      const sys_days __one = __first + (__start - weekday{__first});
      return __use(__one + weeks{__week - 1} + (weekday(__weekday) - __start));
    };
    if (__has(__year) && __has(__weekday)) {
      if (__has(__sunday_week) && !__in_week(__sunday_week, Sunday)) return false;
      if (__has(__monday_week) && !__in_week(__monday_week, Monday)) return false;
    }
    if (__has(__hour12) && __has(__afternoon) && !__agree(__hour, __hour12 % 12 + 12 * __afternoon)) return false;
    if (__has(__hour) && __has(__hour12) && (__hour + 11) % 12 + 1 != __hour12) return false;
    if (__has(__hour) && __has(__afternoon) && __hour < 24 && __hour / 12 != __afternoon) return false;
    return true;
  }

  bool __has_date() const { return __has(__year) && __has(__month) && __has(__day); }
  // An hour from 1 to 12 alone doesn't say which half of the day it is.
  bool __has_time() const { return !(__has(__hour12) || __has(__afternoon)) || __has(__hour); }
  bool __says_time() const { return __has(__hour) || __has(__minute) || __has(__second); }

  sys_days __date() const { return year_month_day{year{__year}, month(__month), day(__day)}; }
  seconds __offset_seconds() const { return minutes{__has(__offset) ? __offset : 0}; }

  template <class _Duration>
  auto __time(int __most_seconds = 59) const {
    using _Precision = typename hh_mm_ss<_Duration>::precision;
    constexpr int __width = hh_mm_ss<_Duration>::fractional_width;
    long long __part = __decimals;
    for (int __i = __places; __i < __width; ++__i) __part *= 10;
    for (int __i = __width; __i < __places; ++__i) __part /= 10;
    const int __whole = __has(__second) ? __second < __most_seconds ? __second : __most_seconds : 0;
    return hours{__has(__hour) ? __hour : 0} + minutes{__has(__minute) ? __minute : 0} + seconds{__whole} +
           _Precision{static_cast<typename _Precision::rep>(__part)};
  }
};

template <class _CharT, class _Traits>
class __clover_reader {
  using _Moment = __clover_moment;
  basic_streambuf<_CharT, _Traits> *__in_;
  bool __ended_ = false;

  // The next character, or 0 for the end and for one outside of ASCII.
  char __next() {
    const auto __c = __in_->sgetc();
    if (_Traits::eq_int_type(__c, _Traits::eof())) return __ended_ = true, '\0';
    return __plain(_Traits::to_char_type(__c));
  }
  void __skip() { __in_->sbumpc(); }
  static char __plain(_CharT __c) { return __c > _CharT(0) && __c < _CharT(127) ? static_cast<char>(__c) : '\0'; }
  static bool __digit(char __c) { return __c >= '0' && __c <= '9'; }
  static bool __space(char __c) { return __c == ' ' || (__c >= '\t' && __c <= '\r'); }
  static bool __letter(char __c) { return (__c | 32) >= 'a' && (__c | 32) <= 'z'; }

  bool __number(int &__field, int __width, int __from, int __to, bool __may_be_negative = false) {
    int __value = 0, __count = 0;
    bool __negative = false;
    if (__may_be_negative) {
      const char __c = __next();
      __negative = __c == '-';
      if (__negative || __c == '+') __skip();
    }
    for (; __count < __width && __digit(__next()) && __value < 100'000'000; ++__count) {
      __value = __value * 10 + (__next() - '0');
      __skip();
    }
    if (__negative) __value = -__value;
    return __count && __value >= __from && __value <= __to && _Moment::__agree(__field, __value);
  }

  // One of some names, in full or only its first three letters.
  bool __name(int &__field, const char *const *__names, int __count, int __from) {
    char __word[16] = {};
    int __size = 0;
    const auto __starts = [&](const char *__name, int __length) {
      for (int __i = 0; __i < __length; ++__i)
        if ((__name[__i] | 32) != __word[__i]) return false;
      return true;
    };
    for (char __c; __size < 15 && __letter(__c = __next()); __skip()) {
      __word[__size] = static_cast<char>(__c | 32);
      bool __fits = false;
      for (int __i = 0; __i < __count; ++__i) __fits |= __starts(__names[__i], __size + 1);
      if (!__fits) break;
      ++__size;
    }
    for (int __i = 0; __i < __count; ++__i)
      if (__starts(__names[__i], __size) && (__size == 3 || (__size && !__names[__i][__size])))
        return _Moment::__agree(__field, __from + __i);
    return false;
  }

  bool __second(_Moment &__m, int __width, int __places) {
    if (!__places) return __number(__m.__second, __width < 0 ? 2 : __width, 0, 60);
    if (__width < 0) __width = 3 + __places;
    int __value = 0, __count = 0;
    for (; __count < __width && __digit(__next()) && __value < 1000; ++__count) {
      __value = __value * 10 + (__next() - '0');
      __skip();
    }
    if (!__count || __value > 60 || !_Moment::__agree(__m.__second, __value)) return false;
    if (__count >= __width || __next() != '.') return true;
    __skip();
    __m.__decimals = 0, __m.__places = 0;
    for (++__count; __count < __width && __digit(__next()); ++__count, __skip())
      if (__m.__places < 18) __m.__decimals = __m.__decimals * 10 + (__next() - '0'), ++__m.__places;
    return true;
  }

  bool __zone_offset(int &__field, bool __modified) {
    int __hours = _Moment::__none, __minutes = _Moment::__none;
    const char __sign = __next();
    if (__sign == '-' || __sign == '+') __skip();
    const auto __two = [&](int &__part, int __most) {
      if (!__digit(__next())) return false;
      __part = __next() - '0';
      __skip();
      if (!__digit(__next())) return false;
      __part = __part * 10 + (__next() - '0');
      __skip();
      return __part <= __most;
    };
    if (__modified) {
      if (!__number(__hours, 2, 0, 23)) return false;
      if (__next() == ':' && (__skip(), !__two(__minutes, 59))) return false;
    } else {
      if (!__two(__hours, 23)) return false;
      if (__digit(__next()) && !__two(__minutes, 59)) return false;
    }
    const int __all = __hours * 60 + (__minutes > 0 ? __minutes : 0);
    return _Moment::__agree(__field, __sign == '-' ? -__all : __all);
  }

  static bool __contains(const char *__all, char __one) {
    while (*__all && *__all != __one) ++__all;
    return *__all;
  }

  bool __part(char __flag, bool __modified, int __width, _Moment &__m, basic_string<_CharT, _Traits> &__zone,
              int __places, bool __is_duration) {
    static constexpr const char *__days[] = {"sunday",   "monday", "tuesday", "wednesday",
                                             "thursday", "friday", "saturday"};
    static constexpr const char *__months[] = {"january", "february", "march",     "april",   "may",      "june",
                                               "july",    "august",   "september", "october", "november", "december"};
    static constexpr const char *__halves[] = {"am", "pm"};
    const auto __up_to = [&](int __digits) { return __width < 0 ? __digits : __width; };
    const auto __several = [&](const char *__format) {
      for (; *__format; ++__format)
        if (!(*__format == '%' ? __part(*++__format, false, -1, __m, __zone, __places, __is_duration)
                               : __text(*__format)))
          return false;
      return true;
    };
    switch (__flag) {
    case '%': return __text('%');
    case 'n': return __space(__next()) && (__skip(), true);
    case 't': return __space(__next()) ? (__skip(), true) : true;
    case 'a': case 'A': return __name(__m.__weekday, __days, 7, 0);
    case 'b': case 'B': case 'h': return __name(__m.__month, __months, 12, 1);
    case 'p': return __name(__m.__afternoon, __halves, 2, 0);
    case 'c': return __several("%a %b %d %H:%M:%S %Y");
    case 'D': case 'x': return __several("%m/%d/%y");
    case 'F': return __number(__m.__year, __up_to(4), -32767, 32767, true) && __several("-%m-%d");
    case 'R': return __several("%H:%M");
    case 'r': return __several("%I:%M:%S %p");
    case 'T': case 'X': return __several("%H:%M:%S");
    case 'C': return __number(__m.__century, __up_to(2), -327, 327, true);
    case 'y': return __number(__m.__short_year, __up_to(2), 0, 99);
    case 'Y': return __number(__m.__year, __up_to(4), -32767, 32767, true);
    case 'g': return __number(__m.__short_iso_year, __up_to(2), 0, 99);
    case 'G': return __number(__m.__iso_year, __up_to(4), -32766, 32766, true);
    case 'V': return __number(__m.__iso_week, __up_to(2), 1, 53);
    case 'U': return __number(__m.__sunday_week, __up_to(2), 0, 53);
    case 'W': return __number(__m.__monday_week, __up_to(2), 0, 53);
    case 'm': return __number(__m.__month, __up_to(2), 1, 12);
    case 'd': case 'e': return __number(__m.__day, __up_to(2), 1, 31);
    case 'j':
      return __is_duration ? __number(__m.__day_of_year, __up_to(3), 0, 99'999'999)
                           : __number(__m.__day_of_year, __up_to(3), 1, 366);
    case 'H': return __number(__m.__hour, __up_to(2), 0, __is_duration ? 99'999'999 : 23);
    case 'I': return __number(__m.__hour12, __up_to(2), 1, 12);
    case 'M': return __number(__m.__minute, __up_to(2), 0, 59);
    case 'S': return __second(__m, __width, __places);
    case 'u': {
      int __day = _Moment::__none;
      return __number(__day, __up_to(1), 1, 7) && _Moment::__agree(__m.__weekday, __day % 7);
    }
    case 'w': return __number(__m.__weekday, __up_to(1), 0, 6);
    case 'z': return __zone_offset(__m.__offset, __modified);
    case 'Z': {
      const auto __before = __zone.size();
      for (char __c = __next(); __letter(__c) || __digit(__c) || (__c && __contains("_/-+", __c)); __c = __next()) {
        __zone += static_cast<_CharT>(__c);
        __skip();
      }
      return __zone.size() > __before;
    }
    default: return false;
    }
  }

  bool __text(_CharT __wanted) {
    if (__space(__plain(__wanted))) {
      while (__space(__next())) __skip();
      return true;
    }
    const auto __c = __in_->sgetc();
    if (_Traits::eq_int_type(__c, _Traits::eof())) return __ended_ = true, false;
    if (!_Traits::eq(_Traits::to_char_type(__c), __wanted)) return false;
    __skip();
    return true;
  }

public:
  explicit __clover_reader(basic_istream<_CharT, _Traits> &__stream) : __in_(__stream.rdbuf()) {}
  bool __ended() const { return __ended_; }

  bool __read(const _CharT *__format, _Moment &__m, basic_string<_CharT, _Traits> &__zone, int __places,
              bool __is_duration) {
    for (; *__format; ++__format) {
      if (*__format != _CharT('%')) {
        if (!__text(*__format)) return false;
        continue;
      }
      char __flag = __plain(*++__format), __modifier = '\0';
      int __width = -1;
      if (__flag == 'E' || __flag == 'O') {
        __modifier = __flag;
        __flag = __plain(*++__format);
        if (!__contains(__modifier == 'E' ? "cCxXyYz" : "deHImMSuUVwWyz", __flag)) return false;
      } else {
        for (; __digit(__flag); __flag = __plain(*++__format))
          if (__width < 1'000'000) __width = (__width < 0 ? 0 : __width) * 10 + (__flag - '0');
        if (__width == 0) return false;
      }
      if (!__flag || !__part(__flag, __modifier, __width, __m, __zone, __places, __is_duration)) return false;
    }
    return true;
  }
};

// Reads the text, then __set stores the result or says that something is missing.
template <class _CharT, class _Traits, class _Alloc, class _Set>
basic_istream<_CharT, _Traits> &__clover_from_stream(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                                     basic_string<_CharT, _Traits, _Alloc> *__abbrev,
                                                     minutes *__offset, int __places, bool __is_duration,
                                                     _Set __set) {
  typename basic_istream<_CharT, _Traits>::sentry __ready(__in, true);
  if (!__ready) return __in;
  ios_base::iostate __state = ios_base::goodbit;
  try {
    __clover_reader<_CharT, _Traits> __reader(__in);
    __clover_moment __moment;
    basic_string<_CharT, _Traits> __zone;
    const bool __good = __reader.__read(__format, __moment, __zone, __places, __is_duration) &&
                        __moment.__complete() && __set(__moment);
    if (__reader.__ended()) __state |= ios_base::eofbit;
    if (!__good)
      __state |= ios_base::failbit;
    else {
      if (__abbrev && !__zone.empty()) __abbrev->assign(__zone.data(), __zone.size());
      if (__offset && __clover_moment::__has(__moment.__offset)) *__offset = minutes{__moment.__offset};
    }
  } catch (...) {
    // Like every reading function: the error itself only when it is wanted.
    if (__in.exceptions() & ios_base::badbit) {
      try {
        __in.setstate(ios_base::badbit);
      } catch (...) {
      }
      throw;
    }
    __state |= ios_base::badbit;
  }
  __in.setstate(__state);
  return __in;
}

template <class _To, class _From>
constexpr _To __clover_rounded(const _From &__value) {
  if constexpr (treat_as_floating_point_v<typename _To::rep> || is_convertible_v<_From, _To>)
    return duration_cast<_To>(__value);
  else
    return round<_To>(__value);
}

template <class _CharT, class _Traits, class _Rep, class _Period, class _Alloc = allocator<_CharT>>
basic_istream<_CharT, _Traits> &from_stream(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                            duration<_Rep, _Period> &__result,
                                            basic_string<_CharT, _Traits, _Alloc> *__abbrev = nullptr,
                                            minutes *__offset = nullptr) {
  using _Duration = duration<_Rep, _Period>;
  return chrono::__clover_from_stream(
      __in, __format, __abbrev, __offset, hh_mm_ss<_Duration>::fractional_width, true,
      [&](const __clover_moment &__m) {
        const bool __days = __clover_moment::__has(__m.__day_of_year);
        if ((!__days && !__m.__says_time()) || !__m.__has_time() || __m.__second == 60) return false;
        __result = chrono::__clover_rounded<_Duration>(days{__days ? __m.__day_of_year : 0} +
                                                       __m.template __time<_Duration>());
        return true;
      });
}

template <class _Duration, class _CharT, class _Traits, class _Alloc, class _Set>
basic_istream<_CharT, _Traits> &__clover_point(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                               basic_string<_CharT, _Traits, _Alloc> *__abbrev, minutes *__offset,
                                               _Set __set, bool __leap = false) {
  return chrono::__clover_from_stream(__in, __format, __abbrev, __offset, hh_mm_ss<_Duration>::fractional_width, false,
                                      [&](const __clover_moment &__m) {
                                        return __m.__has_date() && __m.__has_time() &&
                                               (__leap || __m.__second != 60) && __set(__m);
                                      });
}

template <class _CharT, class _Traits, class _Duration, class _Alloc = allocator<_CharT>>
basic_istream<_CharT, _Traits> &from_stream(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                            sys_time<_Duration> &__result,
                                            basic_string<_CharT, _Traits, _Alloc> *__abbrev = nullptr,
                                            minutes *__offset = nullptr) {
  return chrono::__clover_point<_Duration>(__in, __format, __abbrev, __offset, [&](const __clover_moment &__m) {
    __result = sys_time<_Duration>{chrono::__clover_rounded<_Duration>(
        __m.__date().time_since_epoch() + __m.template __time<_Duration>() - __m.__offset_seconds())};
    return true;
  });
}

template <class _CharT, class _Traits, class _Duration, class _Alloc = allocator<_CharT>>
basic_istream<_CharT, _Traits> &from_stream(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                            local_time<_Duration> &__result,
                                            basic_string<_CharT, _Traits, _Alloc> *__abbrev = nullptr,
                                            minutes *__offset = nullptr) {
  return chrono::__clover_point<_Duration>(__in, __format, __abbrev, __offset, [&](const __clover_moment &__m) {
    __result = local_time<_Duration>{chrono::__clover_rounded<_Duration>(__m.__date().time_since_epoch() +
                                                                         __m.template __time<_Duration>())};
    return true;
  });
}

template <class _CharT, class _Traits, class _Duration, class _Alloc = allocator<_CharT>>
basic_istream<_CharT, _Traits> &from_stream(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                            file_time<_Duration> &__result,
                                            basic_string<_CharT, _Traits, _Alloc> *__abbrev = nullptr,
                                            minutes *__offset = nullptr) {
  return chrono::__clover_point<_Duration>(__in, __format, __abbrev, __offset, [&](const __clover_moment &__m) {
    const auto __time =
        file_clock::from_sys(__m.__date() + __m.template __time<_Duration>() - __m.__offset_seconds());
    __result = file_time<_Duration>{chrono::__clover_rounded<_Duration>(__time.time_since_epoch())};
    return true;
  });
}

template <class _CharT, class _Traits, class _Duration, class _Alloc = allocator<_CharT>>
basic_istream<_CharT, _Traits> &from_stream(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                            utc_time<_Duration> &__result,
                                            basic_string<_CharT, _Traits, _Alloc> *__abbrev = nullptr,
                                            minutes *__offset = nullptr) {
  return chrono::__clover_point<_Duration>(
      __in, __format, __abbrev, __offset,
      [&](const __clover_moment &__m) {
        auto __time =
            utc_clock::from_sys(__m.__date() + __m.template __time<_Duration>() - __m.__offset_seconds());
        if (__m.__second == 60) {
          __time += seconds{1};
          if (!chrono::get_leap_second_info(__time).is_leap_second) return false;
        }
        __result = utc_time<_Duration>{chrono::__clover_rounded<_Duration>(__time.time_since_epoch())};
        return true;
      },
      true);
}

// These two clocks start on other days, and know no leap seconds.
template <class _CharT, class _Traits, class _Duration, class _Alloc = allocator<_CharT>>
basic_istream<_CharT, _Traits> &from_stream(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                            tai_time<_Duration> &__result,
                                            basic_string<_CharT, _Traits, _Alloc> *__abbrev = nullptr,
                                            minutes *__offset = nullptr) {
  return chrono::__clover_point<_Duration>(__in, __format, __abbrev, __offset, [&](const __clover_moment &__m) {
    const auto __time = __m.__date() - sys_days{1958y / January / 1} + __m.template __time<_Duration>();
    __result = tai_time<_Duration>{chrono::__clover_rounded<_Duration>(__time - __m.__offset_seconds())};
    return true;
  });
}

template <class _CharT, class _Traits, class _Duration, class _Alloc = allocator<_CharT>>
basic_istream<_CharT, _Traits> &from_stream(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                            gps_time<_Duration> &__result,
                                            basic_string<_CharT, _Traits, _Alloc> *__abbrev = nullptr,
                                            minutes *__offset = nullptr) {
  return chrono::__clover_point<_Duration>(__in, __format, __abbrev, __offset, [&](const __clover_moment &__m) {
    const auto __time = __m.__date() - sys_days{1980y / January / 6} + __m.template __time<_Duration>();
    __result = gps_time<_Duration>{chrono::__clover_rounded<_Duration>(__time - __m.__offset_seconds())};
    return true;
  });
}

// The parts of a date, each with what a text must say about it.
template <class _Type>
struct __clover_calendar;
template <>
struct __clover_calendar<day> {
  static bool __set(day &__result, const __clover_moment &__m) {
    return __m.__has(__m.__day) && (__result = day(__m.__day), true);
  }
};
template <>
struct __clover_calendar<month> {
  static bool __set(month &__result, const __clover_moment &__m) {
    return __m.__has(__m.__month) && (__result = month(__m.__month), true);
  }
};
template <>
struct __clover_calendar<year> {
  static bool __set(year &__result, const __clover_moment &__m) {
    return __m.__has(__m.__year) && (__result = year{__m.__year}, true);
  }
};
template <>
struct __clover_calendar<weekday> {
  static bool __set(weekday &__result, const __clover_moment &__m) {
    return __m.__has(__m.__weekday) && (__result = weekday(__m.__weekday), true);
  }
};
template <>
struct __clover_calendar<month_day> {
  static bool __set(month_day &__result, const __clover_moment &__m) {
    if (!__m.__has(__m.__month) || !__m.__has(__m.__day)) return false;
    const month_day __read = month(__m.__month) / day(__m.__day);
    return __read.ok() && (__result = __read, true);
  }
};
template <>
struct __clover_calendar<year_month> {
  static bool __set(year_month &__result, const __clover_moment &__m) {
    return __m.__has(__m.__year) && __m.__has(__m.__month) &&
           (__result = year{__m.__year} / month(__m.__month), true);
  }
};
template <>
struct __clover_calendar<year_month_day> {
  static bool __set(year_month_day &__result, const __clover_moment &__m) {
    return __m.__has_date() && (__result = __m.__date(), true);
  }
};

template <class _CharT, class _Traits, class _Type, class _Alloc = allocator<_CharT>>
  requires requires { sizeof(__clover_calendar<_Type>); }
basic_istream<_CharT, _Traits> &from_stream(basic_istream<_CharT, _Traits> &__in, const _CharT *__format,
                                            _Type &__result,
                                            basic_string<_CharT, _Traits, _Alloc> *__abbrev = nullptr,
                                            minutes *__offset = nullptr) {
  return chrono::__clover_from_stream(
      __in, __format, __abbrev, __offset, 0, false,
      [&](const __clover_moment &__m) { return __clover_calendar<_Type>::__set(__result, __m); });
}

template <class _CharT, class _Traits, class _Alloc, class _Parsable>
struct __clover_parse {
  const _CharT *__format;
  _Parsable *__result;
  basic_string<_CharT, _Traits, _Alloc> *__abbrev;
  minutes *__offset;

  friend basic_istream<_CharT, _Traits> &operator>>(basic_istream<_CharT, _Traits> &__in, const __clover_parse &__p) {
    if (__p.__offset)
      from_stream(__in, __p.__format, *__p.__result, __p.__abbrev, __p.__offset);
    else if (__p.__abbrev)
      from_stream(__in, __p.__format, *__p.__result, __p.__abbrev);
    else
      from_stream(__in, __p.__format, *__p.__result);
    return __in;
  }
};
// The first two forms must also work with a from_stream of the program that
// takes nothing more.
template <class _CharT, class _Traits, class _Parsable>
struct __clover_parse<_CharT, _Traits, void, _Parsable> {
  const _CharT *__format;
  _Parsable *__result;

  friend basic_istream<_CharT, _Traits> &operator>>(basic_istream<_CharT, _Traits> &__in, const __clover_parse &__p) {
    from_stream(__in, __p.__format, *__p.__result);
    return __in;
  }
};

template <class _CharT, class _Traits, class _Parsable, class... _More>
concept __clover_parsable =
    requires(basic_istream<_CharT, _Traits> &__in, const _CharT *__format, _Parsable &__result, _More *...__more) {
      from_stream(__in, __format, __result, __more...);
    };

template <class _CharT, class _Parsable>
  requires __clover_parsable<_CharT, char_traits<_CharT>, _Parsable>
[[nodiscard]] auto parse(const _CharT *__format, _Parsable &__result) {
  return __clover_parse<_CharT, char_traits<_CharT>, void, _Parsable>{__format, &__result};
}
template <class _CharT, class _Traits, class _Alloc, class _Parsable>
  requires __clover_parsable<_CharT, _Traits, _Parsable>
[[nodiscard]] auto parse(const basic_string<_CharT, _Traits, _Alloc> &__format, _Parsable &__result) {
  return __clover_parse<_CharT, _Traits, void, _Parsable>{__format.c_str(), &__result};
}
template <class _CharT, class _Traits, class _Alloc, class _Parsable>
  requires __clover_parsable<_CharT, _Traits, _Parsable, basic_string<_CharT, _Traits, _Alloc>>
[[nodiscard]] auto parse(const _CharT *__format, _Parsable &__result,
                         basic_string<_CharT, _Traits, _Alloc> &__abbrev) {
  return __clover_parse<_CharT, _Traits, _Alloc, _Parsable>{__format, &__result, &__abbrev, nullptr};
}
template <class _CharT, class _Traits, class _Alloc, class _Parsable>
  requires __clover_parsable<_CharT, _Traits, _Parsable, basic_string<_CharT, _Traits, _Alloc>>
[[nodiscard]] auto parse(const basic_string<_CharT, _Traits, _Alloc> &__format, _Parsable &__result,
                         basic_string<_CharT, _Traits, _Alloc> &__abbrev) {
  return __clover_parse<_CharT, _Traits, _Alloc, _Parsable>{__format.c_str(), &__result, &__abbrev, nullptr};
}
template <class _CharT, class _Parsable>
  requires __clover_parsable<_CharT, char_traits<_CharT>, _Parsable, basic_string<_CharT>, minutes>
[[nodiscard]] auto parse(const _CharT *__format, _Parsable &__result, minutes &__offset) {
  return __clover_parse<_CharT, char_traits<_CharT>, allocator<_CharT>, _Parsable>{__format, &__result, nullptr,
                                                                                &__offset};
}
template <class _CharT, class _Traits, class _Alloc, class _Parsable>
  requires __clover_parsable<_CharT, _Traits, _Parsable, basic_string<_CharT, _Traits>, minutes>
[[nodiscard]] auto parse(const basic_string<_CharT, _Traits, _Alloc> &__format, _Parsable &__result,
                         minutes &__offset) {
  return __clover_parse<_CharT, _Traits, allocator<_CharT>, _Parsable>{__format.c_str(), &__result, nullptr,
                                                                    &__offset};
}
template <class _CharT, class _Traits, class _Alloc, class _Parsable>
  requires __clover_parsable<_CharT, _Traits, _Parsable, basic_string<_CharT, _Traits, _Alloc>, minutes>
[[nodiscard]] auto parse(const _CharT *__format, _Parsable &__result,
                         basic_string<_CharT, _Traits, _Alloc> &__abbrev, minutes &__offset) {
  return __clover_parse<_CharT, _Traits, _Alloc, _Parsable>{__format, &__result, &__abbrev, &__offset};
}
template <class _CharT, class _Traits, class _Alloc, class _Parsable>
  requires __clover_parsable<_CharT, _Traits, _Parsable, basic_string<_CharT, _Traits, _Alloc>, minutes>
[[nodiscard]] auto parse(const basic_string<_CharT, _Traits, _Alloc> &__format, _Parsable &__result,
                         basic_string<_CharT, _Traits, _Alloc> &__abbrev, minutes &__offset) {
  return __clover_parse<_CharT, _Traits, _Alloc, _Parsable>{__format.c_str(), &__result, &__abbrev, &__offset};
}

}  // namespace chrono
_LIBCPP_END_NAMESPACE_STD

_LIBCPP_POP_MACROS

#endif
