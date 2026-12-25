// std::chrono::clock_cast of C++20, written for Clover Notebook.
// https://en.cppreference.com/w/cpp/chrono/clock_cast
#pragma once
#include <__chrono/system_clock.h>
#include <__chrono/time_point.h>
#include <__chrono/utc_clock.h>
#include <__config>
#include <type_traits>

#pragma GCC system_header

#if _LIBCPP_STD_VER >= 20

_LIBCPP_PUSH_MACROS
#include <__undef_macros>

_LIBCPP_BEGIN_NAMESPACE_STD
namespace chrono {

template <class _Dest, class _Source>
struct clock_time_conversion {};

template <class _Clock>
struct clock_time_conversion<_Clock, _Clock> {
  template <class _Duration>
  time_point<_Clock, _Duration> operator()(const time_point<_Clock, _Duration> &__t) const { return __t; }
};
template <>
struct clock_time_conversion<system_clock, system_clock> {
  template <class _Duration>
  sys_time<_Duration> operator()(const sys_time<_Duration> &__t) const { return __t; }
};
template <>
struct clock_time_conversion<utc_clock, utc_clock> {
  template <class _Duration>
  utc_time<_Duration> operator()(const utc_time<_Duration> &__t) const { return __t; }
};
template <>
struct clock_time_conversion<utc_clock, system_clock> {
  template <class _Duration>
  auto operator()(const sys_time<_Duration> &__t) const { return utc_clock::from_sys(__t); }
};
template <>
struct clock_time_conversion<system_clock, utc_clock> {
  template <class _Duration>
  auto operator()(const utc_time<_Duration> &__t) const { return utc_clock::to_sys(__t); }
};
template <class _Source>
struct clock_time_conversion<system_clock, _Source> {
  template <class _Duration>
    requires requires(const time_point<_Source, _Duration> &__t) { _Source::to_sys(__t); }
  auto operator()(const time_point<_Source, _Duration> &__t) const { return _Source::to_sys(__t); }
};
template <class _Dest>
struct clock_time_conversion<_Dest, system_clock> {
  template <class _Duration>
    requires requires(const sys_time<_Duration> &__t) { _Dest::from_sys(__t); }
  auto operator()(const sys_time<_Duration> &__t) const { return _Dest::from_sys(__t); }
};
template <class _Source>
struct clock_time_conversion<utc_clock, _Source> {
  template <class _Duration>
    requires requires(const time_point<_Source, _Duration> &__t) { _Source::to_utc(__t); }
  auto operator()(const time_point<_Source, _Duration> &__t) const { return _Source::to_utc(__t); }
};
template <class _Dest>
struct clock_time_conversion<_Dest, utc_clock> {
  template <class _Duration>
    requires requires(const utc_time<_Duration> &__t) { _Dest::from_utc(__t); }
  auto operator()(const utc_time<_Duration> &__t) const { return _Dest::from_utc(__t); }
};

template <class _Dest, class _Source, class _Duration>
concept __clover_converts =
    requires(const time_point<_Source, _Duration> &__t) { clock_time_conversion<_Dest, _Source>{}(__t); };

template <class _Dest, class _Source>
struct __clover_step {
  template <class _Time>
  auto operator()(const _Time &__t) const { return clock_time_conversion<_Dest, _Source>{}(__t); }
};

// The way with the fewest steps: directly, through one of the two clocks that
// others are defined by, or through both.
template <class _Dest, class _Source, class _Duration>
  requires is_clock_v<_Dest> && is_clock_v<_Source>
[[nodiscard]] auto clock_cast(const time_point<_Source, _Duration> &__t) {
  using _Common = common_type_t<_Duration, seconds>;
  constexpr bool __from_sys = __clover_converts<_Dest, system_clock, _Common>;
  constexpr bool __from_utc = __clover_converts<_Dest, utc_clock, _Common>;
  if constexpr (__clover_converts<_Dest, _Source, _Duration>)
    return clock_time_conversion<_Dest, _Source>{}(__t);
  else if constexpr (__clover_converts<system_clock, _Source, _Duration> && __from_sys)
    return __clover_step<_Dest, system_clock>{}(__clover_step<system_clock, _Source>{}(__t));
  else if constexpr (__clover_converts<utc_clock, _Source, _Duration> && __from_utc)
    return __clover_step<_Dest, utc_clock>{}(__clover_step<utc_clock, _Source>{}(__t));
  else if constexpr (__clover_converts<system_clock, _Source, _Duration> && __from_utc)
    return __clover_step<_Dest, utc_clock>{}(utc_clock::from_sys(__clover_step<system_clock, _Source>{}(__t)));
  else {
    static_assert(__clover_converts<utc_clock, _Source, _Duration> && __from_sys,
                  "There is no conversion between these two clocks.");
    return __clover_step<_Dest, system_clock>{}(utc_clock::to_sys(__clover_step<utc_clock, _Source>{}(__t)));
  }
}

}  // namespace chrono
_LIBCPP_END_NAMESPACE_STD

_LIBCPP_POP_MACROS

#endif
