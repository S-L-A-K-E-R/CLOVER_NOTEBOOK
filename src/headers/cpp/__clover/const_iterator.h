// std::const_iterator and basic_const_iterator of C++23, written for Clover Notebook.
// https://en.cppreference.com/w/cpp/iterator/basic_const_iterator
#pragma once
#include <__config>
#include <__iterator/concepts.h>
#include <__iterator/iter_move.h>
#include <__iterator/iterator_traits.h>
#include <__type_traits/common_reference.h>
#include <compare>
#include <concepts>
#include <utility>

#pragma GCC system_header

#if _LIBCPP_STD_VER >= 23

_LIBCPP_PUSH_MACROS
#include <__undef_macros>

_LIBCPP_BEGIN_NAMESPACE_STD

template <indirectly_readable _Iter>
using iter_const_reference_t = common_reference_t<const iter_value_t<_Iter>&&, iter_reference_t<_Iter>>;

template <class _Iter>
concept __constant_iterator = input_iterator<_Iter> && same_as<iter_const_reference_t<_Iter>, iter_reference_t<_Iter>>;

template <input_iterator _Iter>
class basic_const_iterator;

template <class _Type>
inline constexpr bool __is_basic_const_iterator = false;
template <class _Iter>
inline constexpr bool __is_basic_const_iterator<basic_const_iterator<_Iter>> = true;

template <input_iterator _Iter>
struct __const_iterator {
  using type = basic_const_iterator<_Iter>;
};
template <__constant_iterator _Iter>
struct __const_iterator<_Iter> {
  using type = _Iter;
};
template <input_iterator _Iter>
using const_iterator = __const_iterator<_Iter>::type;

template <class _Sent>
struct __const_sentinel {
  using type = _Sent;
};
template <input_iterator _Sent>
struct __const_sentinel<_Sent> {
  using type = const_iterator<_Sent>;
};
template <semiregular _Sent>
using const_sentinel = __const_sentinel<_Sent>::type;

template <class _Iter>
struct __const_iterator_category {};
template <forward_iterator _Iter>
struct __const_iterator_category<_Iter> {
  using iterator_category = iterator_traits<_Iter>::iterator_category;
};

template <input_iterator _Iter>
class basic_const_iterator : public __const_iterator_category<_Iter> {
  _Iter __current_ = _Iter();
  using __reference        = iter_const_reference_t<_Iter>;
  using __rvalue_reference = common_reference_t<const iter_value_t<_Iter>&&, iter_rvalue_reference_t<_Iter>>;

  template <class _Other>
  static constexpr bool __different = !same_as<remove_cvref_t<_Other>, basic_const_iterator>;

public:
  using iterator_concept =
      conditional_t<contiguous_iterator<_Iter>,
                    contiguous_iterator_tag,
                    conditional_t<random_access_iterator<_Iter>,
                                  random_access_iterator_tag,
                                  conditional_t<bidirectional_iterator<_Iter>,
                                                bidirectional_iterator_tag,
                                                conditional_t<forward_iterator<_Iter>, forward_iterator_tag, input_iterator_tag>>>>;
  using value_type      = iter_value_t<_Iter>;
  using difference_type = iter_difference_t<_Iter>;

  basic_const_iterator()
    requires default_initializable<_Iter>
  = default;
  constexpr basic_const_iterator(_Iter __current) : __current_(std::move(__current)) {}
  template <convertible_to<_Iter> _Other>
  constexpr basic_const_iterator(basic_const_iterator<_Other> __other) : __current_(std::move(__other).base()) {}
  template <class _Other>
    requires __different<_Other> && convertible_to<_Other, _Iter>
  constexpr basic_const_iterator(_Other&& __current) : __current_(std::forward<_Other>(__current)) {}

  constexpr const _Iter& base() const& noexcept { return __current_; }
  constexpr _Iter base() && { return std::move(__current_); }

  constexpr __reference operator*() const { return static_cast<__reference>(*__current_); }
  constexpr const auto* operator->() const
    requires is_lvalue_reference_v<iter_reference_t<_Iter>> &&
             same_as<remove_cvref_t<iter_reference_t<_Iter>>, value_type>
  {
    if constexpr (contiguous_iterator<_Iter>)
      return std::to_address(__current_);
    else
      return std::addressof(*__current_);
  }

  constexpr basic_const_iterator& operator++() {
    ++__current_;
    return *this;
  }
  constexpr void operator++(int) { ++__current_; }
  constexpr basic_const_iterator operator++(int)
    requires forward_iterator<_Iter>
  {
    auto __before = *this;
    ++*this;
    return __before;
  }
  constexpr basic_const_iterator& operator--()
    requires bidirectional_iterator<_Iter>
  {
    --__current_;
    return *this;
  }
  constexpr basic_const_iterator operator--(int)
    requires bidirectional_iterator<_Iter>
  {
    auto __before = *this;
    --*this;
    return __before;
  }
  constexpr basic_const_iterator& operator+=(difference_type __n)
    requires random_access_iterator<_Iter>
  {
    __current_ += __n;
    return *this;
  }
  constexpr basic_const_iterator& operator-=(difference_type __n)
    requires random_access_iterator<_Iter>
  {
    __current_ -= __n;
    return *this;
  }
  constexpr __reference operator[](difference_type __n) const
    requires random_access_iterator<_Iter>
  {
    return static_cast<__reference>(__current_[__n]);
  }

  template <sentinel_for<_Iter> _Sent>
  constexpr bool operator==(const _Sent& __other) const {
    return __current_ == __other;
  }
  template <class _Other>
    requires(!__is_basic_const_iterator<_Other>) && __constant_iterator<_Other> && convertible_to<const _Iter&, _Other>
  constexpr operator _Other() const& {
    return __current_;
  }
  template <class _Other>
    requires(!__is_basic_const_iterator<_Other>) && __constant_iterator<_Other> && convertible_to<_Iter, _Other>
  constexpr operator _Other() && {
    return std::move(__current_);
  }

  constexpr auto operator<=>(const basic_const_iterator& __other) const
    requires random_access_iterator<_Iter> && three_way_comparable<_Iter>
  {
    return __current_ <=> __other.__current_;
  }
  constexpr bool operator<(const basic_const_iterator& __other) const
    requires random_access_iterator<_Iter>
  {
    return __current_ < __other.__current_;
  }
  constexpr bool operator>(const basic_const_iterator& __other) const
    requires random_access_iterator<_Iter>
  {
    return __other < *this;
  }
  constexpr bool operator<=(const basic_const_iterator& __other) const
    requires random_access_iterator<_Iter>
  {
    return !(__other < *this);
  }
  constexpr bool operator>=(const basic_const_iterator& __other) const
    requires random_access_iterator<_Iter>
  {
    return !(*this < __other);
  }
  template <class _Other>
    requires(__different<_Other> && !__is_basic_const_iterator<_Other> && random_access_iterator<_Iter> &&
             totally_ordered_with<_Iter, _Other>)
  constexpr auto operator<=>(const _Other& __other) const {
    return __current_ < __other   ? weak_ordering::less
           : __other < __current_ ? weak_ordering::greater
                                  : weak_ordering::equivalent;
  }

  friend constexpr basic_const_iterator operator+(const basic_const_iterator& __it, difference_type __n)
    requires random_access_iterator<_Iter>
  {
    return basic_const_iterator(__it.__current_ + __n);
  }
  friend constexpr basic_const_iterator operator+(difference_type __n, const basic_const_iterator& __it)
    requires random_access_iterator<_Iter>
  {
    return basic_const_iterator(__it.__current_ + __n);
  }
  friend constexpr basic_const_iterator operator-(const basic_const_iterator& __it, difference_type __n)
    requires random_access_iterator<_Iter>
  {
    return basic_const_iterator(__it.__current_ - __n);
  }
  template <sized_sentinel_for<_Iter> _Sent>
  constexpr difference_type operator-(const _Sent& __other) const {
    return __current_ - __other;
  }
  template <class _Sent>
    requires(__different<_Sent> && sized_sentinel_for<_Sent, _Iter>)
  friend constexpr difference_type operator-(const _Sent& __other, const basic_const_iterator& __it) {
    return __other - __it.__current_;
  }
  friend constexpr __rvalue_reference iter_move(const basic_const_iterator& __it) noexcept(
      noexcept(static_cast<__rvalue_reference>(ranges::iter_move(__it.__current_)))) {
    return static_cast<__rvalue_reference>(ranges::iter_move(__it.__current_));
  }
};

template <class _Iter, common_with<_Iter> _Other>
  requires input_iterator<common_type_t<_Iter, _Other>>
struct common_type<basic_const_iterator<_Iter>, _Other> {
  using type = basic_const_iterator<common_type_t<_Iter, _Other>>;
};
template <class _Iter, common_with<_Iter> _Other>
  requires input_iterator<common_type_t<_Iter, _Other>>
struct common_type<_Other, basic_const_iterator<_Iter>> {
  using type = basic_const_iterator<common_type_t<_Iter, _Other>>;
};
template <class _Iter, common_with<_Iter> _Other>
  requires input_iterator<common_type_t<_Iter, _Other>>
struct common_type<basic_const_iterator<_Iter>, basic_const_iterator<_Other>> {
  using type = basic_const_iterator<common_type_t<_Iter, _Other>>;
};

template <input_iterator _Iter>
constexpr const_iterator<_Iter> make_const_iterator(_Iter __it) {
  return __it;
}
template <semiregular _Sent>
constexpr const_sentinel<_Sent> make_const_sentinel(_Sent __end) {
  return __end;
}

_LIBCPP_END_NAMESPACE_STD

_LIBCPP_POP_MACROS

#endif
