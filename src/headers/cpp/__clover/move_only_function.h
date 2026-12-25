// std::move_only_function of C++23, written for Clover Notebook.
// https://en.cppreference.com/w/cpp/utility/functional/move_only_function
#pragma once
#include <__config>
#include <__functional/function.h>
#include <__functional/invoke.h>
#include <__type_traits/invoke.h>
#include <cstddef>
#include <initializer_list>
#include <new>
#include <type_traits>
#include <utility>

#pragma GCC system_header

#if _LIBCPP_STD_VER >= 23

_LIBCPP_PUSH_MACROS
#include <__undef_macros>

_LIBCPP_BEGIN_NAMESPACE_STD

template <class...>
class move_only_function;

template <class>
inline constexpr bool __is_move_only_function = false;
template <class... _Parts>
inline constexpr bool __is_move_only_function<move_only_function<_Parts...>> = true;
template <class>
inline constexpr bool __is_in_place_type_of = false;
template <class _Type>
inline constexpr bool __is_in_place_type_of<in_place_type_t<_Type>> = true;

template <bool _Noexcept, class _Result, class _Fn, class... _Args>
inline constexpr bool __move_only_callable = is_invocable_r_v<_Result, _Fn, _Args...>;
template <class _Result, class _Fn, class... _Args>
inline constexpr bool __move_only_callable<true, _Result, _Fn, _Args...> =
    is_nothrow_invocable_r_v<_Result, _Fn, _Args...>;

// A function object of any type. Small ones are stored inside.
class __move_only_storage {
  union __space {
    void* __pointer_;
    alignas(max_align_t) unsigned char __bytes_[3 * sizeof(void*)];
  };
  // Destroys the object at the first place, after moving it to the second one
  // if there is any.
  using __manage = void (*)(__space&, __space*) noexcept;

  template <class _Object>
  static constexpr bool __fits =
      sizeof(_Object) <= sizeof(__space) && alignof(_Object) <= alignof(__space) &&
      is_nothrow_move_constructible_v<_Object>;

  __space __space_;
  __manage __manage_ = nullptr;

public:
  __move_only_storage() = default;
  __move_only_storage(__move_only_storage&& __other) noexcept
      : __manage_(std::exchange(__other.__manage_, nullptr)) {
    if (__manage_)
      __manage_(__other.__space_, &__space_);
  }
  __move_only_storage& operator=(__move_only_storage&&) = delete;
  ~__move_only_storage() { __reset(); }

  void __reset() noexcept {
    if (__manage __destroy = std::exchange(__manage_, nullptr))
      __destroy(__space_, nullptr);
  }
  template <class _Object, class... _Args>
  void __emplace(_Args&&... __args) {
    if constexpr (__fits<_Object>) {
      ::new (static_cast<void*>(&__space_)) _Object(std::forward<_Args>(__args)...);
      __manage_ = [](__space& __from, __space* __to) noexcept {
        _Object& __object = *reinterpret_cast<_Object*>(&__from);
        if (__to)
          ::new (static_cast<void*>(__to)) _Object(std::move(__object));
        __object.~_Object();
      };
    } else {
      __space_.__pointer_ = new _Object(std::forward<_Args>(__args)...);
      __manage_           = [](__space& __from, __space* __to) noexcept {
        if (__to)
          __to->__pointer_ = __from.__pointer_;
        else
          delete static_cast<_Object*>(__from.__pointer_);
      };
    }
  }
  template <class _Object>
  _Object& __get() const noexcept {
    __space& __here = const_cast<__space&>(__space_);
    if constexpr (__fits<_Object>)
      return *reinterpret_cast<_Object*>(&__here);
    else
      return *static_cast<_Object*>(__here.__pointer_);
  }
};

#define _FN_CONST
#define _FN_REF
#define _FN_CALLED &
#define _FN_NOEXCEPT false
#include <__clover/move_only_function_call.h>
#define _FN_CONST
#define _FN_REF
#define _FN_CALLED &
#define _FN_NOEXCEPT true
#include <__clover/move_only_function_call.h>
#define _FN_CONST
#define _FN_REF &
#define _FN_CALLED &
#define _FN_NOEXCEPT false
#include <__clover/move_only_function_call.h>
#define _FN_CONST
#define _FN_REF &
#define _FN_CALLED &
#define _FN_NOEXCEPT true
#include <__clover/move_only_function_call.h>
#define _FN_CONST
#define _FN_REF &&
#define _FN_CALLED &&
#define _FN_NOEXCEPT false
#include <__clover/move_only_function_call.h>
#define _FN_CONST
#define _FN_REF &&
#define _FN_CALLED &&
#define _FN_NOEXCEPT true
#include <__clover/move_only_function_call.h>
#define _FN_CONST const
#define _FN_REF
#define _FN_CALLED &
#define _FN_NOEXCEPT false
#include <__clover/move_only_function_call.h>
#define _FN_CONST const
#define _FN_REF
#define _FN_CALLED &
#define _FN_NOEXCEPT true
#include <__clover/move_only_function_call.h>
#define _FN_CONST const
#define _FN_REF &
#define _FN_CALLED &
#define _FN_NOEXCEPT false
#include <__clover/move_only_function_call.h>
#define _FN_CONST const
#define _FN_REF &
#define _FN_CALLED &
#define _FN_NOEXCEPT true
#include <__clover/move_only_function_call.h>
#define _FN_CONST const
#define _FN_REF &&
#define _FN_CALLED &&
#define _FN_NOEXCEPT false
#include <__clover/move_only_function_call.h>
#define _FN_CONST const
#define _FN_REF &&
#define _FN_CALLED &&
#define _FN_NOEXCEPT true
#include <__clover/move_only_function_call.h>

_LIBCPP_END_NAMESPACE_STD

_LIBCPP_POP_MACROS

#endif
