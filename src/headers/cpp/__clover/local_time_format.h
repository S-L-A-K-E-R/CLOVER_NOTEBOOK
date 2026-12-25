// std::chrono::local_time_format of C++20, written for Clover Notebook.
// https://en.cppreference.com/w/cpp/chrono/local_time_format
#pragma once
#include <__chrono/formatter.h>
#include <__chrono/time_point.h>
#include <__chrono/zoned_time.h>
#include <__config>
#include <format>
#include <string>

#pragma GCC system_header

#if _LIBCPP_STD_VER >= 20

_LIBCPP_PUSH_MACROS
#include <__undef_macros>

_LIBCPP_BEGIN_NAMESPACE_STD
namespace chrono {

template <class _Duration>
struct __clover_local_time_format {
  local_time<_Duration> __time;
  const string *__abbrev;
  const seconds *__offset;
};

template <class _Duration>
[[nodiscard]] __clover_local_time_format<_Duration> local_time_format(local_time<_Duration> __time,
                                                                      const string *__abbrev = nullptr,
                                                                      const seconds *__offset = nullptr) {
  return {__time, __abbrev, __offset};
}

// A time zone with one name and one offset, for the formatter of zoned_time.
struct __clover_zone {
  string __abbrev;
  seconds __offset;

  template <class _Duration>
  sys_info get_info(const sys_time<_Duration> &) const {
    return {sys_seconds::min(), sys_seconds::max(), __offset, minutes{0}, __abbrev};
  }
  template <class _Duration>
  auto to_local(const sys_time<_Duration> &__t) const {
    return local_time<common_type_t<_Duration, seconds>>{__t.time_since_epoch() + __offset};
  }
};

}  // namespace chrono

template <class _Duration, __fmt_char_type _CharT>
struct formatter<chrono::__clover_local_time_format<_Duration>, _CharT> {
private:
  using _Zoned = chrono::zoned_time<common_type_t<_Duration, chrono::seconds>, const chrono::__clover_zone *>;
  formatter<_Zoned, _CharT> __inner_;
  bool __needs_abbrev_ = false, __needs_offset_ = false;

public:
  template <class _Context>
  constexpr typename _Context::iterator parse(_Context &__ctx) {
    auto __from = __ctx.begin();
    const auto __end = __inner_.parse(__ctx);
    for (bool __flag = false; __from != __end; ++__from) {
      const _CharT __c = *__from;
      if (!__flag)
        __flag = __c == _CharT('%');
      else if (__c != _CharT('E') && __c != _CharT('O')) {
        __needs_abbrev_ |= __c == _CharT('Z');
        __needs_offset_ |= __c == _CharT('z');
        __flag = false;
      }
    }
    return __end;
  }

  template <class _Context>
  typename _Context::iterator format(const chrono::__clover_local_time_format<_Duration> &__value,
                                     _Context &__ctx) const {
    if (__needs_abbrev_ && !__value.__abbrev)
      std::__throw_format_error("local_time_format was not given the name of a time zone for %Z");
    if (__needs_offset_ && !__value.__offset)
      std::__throw_format_error("local_time_format was not given the offset of a time zone for %z");
    const chrono::__clover_zone __zone{__value.__abbrev ? *__value.__abbrev : string(),
                                       __value.__offset ? *__value.__offset : chrono::seconds{0}};
    const _Zoned __zoned(&__zone, chrono::sys_time<common_type_t<_Duration, chrono::seconds>>{
                                      __value.__time.time_since_epoch() - __zone.__offset});
    return __inner_.format(__zoned, __ctx);
  }
};

_LIBCPP_END_NAMESPACE_STD

_LIBCPP_POP_MACROS

#endif
