// <stdbit.h>, which C++26 takes from C23, written for Clover Notebook. Like
// <stdckdint.h>, it works in every standard. https://wg21.link/P3370
#pragma once
#include <__config>
#include <stddef.h>
#include <stdint.h>

#pragma GCC system_header

#define __STDC_VERSION_STDBIT_H__ 202311L

#define __STDC_ENDIAN_LITTLE__ __ORDER_LITTLE_ENDIAN__
#define __STDC_ENDIAN_BIG__ __ORDER_BIG_ENDIAN__
#define __STDC_ENDIAN_NATIVE__ __BYTE_ORDER__

// Every function takes one of the five unsigned types. Another one, such as int
// or bool, has no __clover_bits and is an error.
template <class _Tp>
struct __clover_bits;
template <class _Tp>
struct __clover_bits_of {
  typedef _Tp __type;
  static const int __bits = sizeof(_Tp) * 8;
  static const _Tp __all  = static_cast<_Tp>(~static_cast<_Tp>(0));

  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __leading_zeros(_Tp __x) _NOEXCEPT {
    return __builtin_clzg(__x, __bits);
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __leading_ones(_Tp __x) _NOEXCEPT {
    return __builtin_clzg(static_cast<__type>(~__x), __bits);
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __trailing_zeros(_Tp __x) _NOEXCEPT {
    return __builtin_ctzg(__x, __bits);
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __trailing_ones(_Tp __x) _NOEXCEPT {
    return __builtin_ctzg(static_cast<__type>(~__x), __bits);
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __first_leading_zero(_Tp __x) _NOEXCEPT {
    return __x == __all ? 0 : __leading_ones(__x) + 1;
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __first_leading_one(_Tp __x) _NOEXCEPT {
    return __x == 0 ? 0 : __leading_zeros(__x) + 1;
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __first_trailing_zero(_Tp __x) _NOEXCEPT {
    return __x == __all ? 0 : __trailing_ones(__x) + 1;
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __first_trailing_one(_Tp __x) _NOEXCEPT {
    return __x == 0 ? 0 : __trailing_zeros(__x) + 1;
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __count_zeros(_Tp __x) _NOEXCEPT {
    return __bits - __count_ones(__x);
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __count_ones(_Tp __x) _NOEXCEPT {
    return __builtin_popcountg(__x);
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR bool __has_single_bit(_Tp __x) _NOEXCEPT {
    return __count_ones(__x) == 1;
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR unsigned int __bit_width(_Tp __x) _NOEXCEPT {
    return __bits - __leading_zeros(__x);
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR _Tp __bit_floor(_Tp __x) _NOEXCEPT {
    return __x == 0 ? 0 : static_cast<__type>(static_cast<__type>(1) << (__bit_width(__x) - 1));
  }
  _LIBCPP_HIDE_FROM_ABI static _LIBCPP_CONSTEXPR _Tp __bit_ceil(_Tp __x) _NOEXCEPT {
    return __x <= 1 ? 1 : __bit_width(static_cast<__type>(__x - 1)) == __bits ? 0 : static_cast<__type>(static_cast<__type>(1) << (__bit_width(static_cast<__type>(__x - 1)) % __bits));
  }
};
template <>
struct __clover_bits<unsigned char> : __clover_bits_of<unsigned char> {};
template <>
struct __clover_bits<unsigned short> : __clover_bits_of<unsigned short> {};
template <>
struct __clover_bits<unsigned int> : __clover_bits_of<unsigned int> {};
template <>
struct __clover_bits<unsigned long> : __clover_bits_of<unsigned long> {};
template <>
struct __clover_bits<unsigned long long> : __clover_bits_of<unsigned long long> {};

#define __CLOVER_BIT_FUNCTION(__suffix, __result, __name, __type)                                                      \
  _LIBCPP_HIDE_FROM_ABI inline _LIBCPP_CONSTEXPR __result stdc_##__name##_##__suffix(__type __value) _NOEXCEPT {       \
    return __clover_bits<__type>::__##__name(__value);                                                                 \
  }
#define __CLOVER_BIT_FUNCTIONS(__name, __result, __uc, __us, __ui, __ul, __ull)                                        \
  template <class _Tp>                                                                                                 \
  _LIBCPP_HIDE_FROM_ABI inline _LIBCPP_CONSTEXPR __result stdc_##__name(_Tp __value) _NOEXCEPT {                       \
    return __clover_bits<_Tp>::__##__name(__value);                                                                    \
  }                                                                                                                    \
  __CLOVER_BIT_FUNCTION(uc, __uc, __name, unsigned char)                                                               \
  __CLOVER_BIT_FUNCTION(us, __us, __name, unsigned short)                                                              \
  __CLOVER_BIT_FUNCTION(ui, __ui, __name, unsigned int)                                                                \
  __CLOVER_BIT_FUNCTION(ul, __ul, __name, unsigned long)                                                               \
  __CLOVER_BIT_FUNCTION(ull, __ull, __name, unsigned long long)
#define __CLOVER_BIT_FUNCTIONS_TO(__name, __result)                                                                    \
  __CLOVER_BIT_FUNCTIONS(__name, __result, __result, __result, __result, __result, __result)

extern "C++" {
__CLOVER_BIT_FUNCTIONS_TO(leading_zeros, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(leading_ones, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(trailing_zeros, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(trailing_ones, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(first_leading_zero, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(first_leading_one, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(first_trailing_zero, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(first_trailing_one, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(count_zeros, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(count_ones, unsigned int)
__CLOVER_BIT_FUNCTIONS_TO(has_single_bit, bool)
__CLOVER_BIT_FUNCTIONS_TO(bit_width, unsigned int)
__CLOVER_BIT_FUNCTIONS(bit_floor, _Tp, unsigned char, unsigned short, unsigned int, unsigned long, unsigned long long)
__CLOVER_BIT_FUNCTIONS(bit_ceil, _Tp, unsigned char, unsigned short, unsigned int, unsigned long, unsigned long long)
}

#undef __CLOVER_BIT_FUNCTIONS_TO
#undef __CLOVER_BIT_FUNCTIONS
#undef __CLOVER_BIT_FUNCTION
