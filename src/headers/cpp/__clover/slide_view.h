// std::views::slide of C++23, written for Clover Notebook.
// https://en.cppreference.com/w/cpp/ranges/slide_view
#pragma once
#include <__config>
#include <__ranges/counted.h>
#include <__clover/ranges_parts.h>

#pragma GCC system_header

#if _LIBCPP_STD_VER >= 23

_LIBCPP_PUSH_MACROS
#include <__undef_macros>

_LIBCPP_BEGIN_NAMESPACE_STD

namespace ranges {

template <class _View>
concept __slide_caches_nothing = random_access_range<_View> && sized_range<_View>;
template <class _View>
concept __slide_caches_last = !__slide_caches_nothing<_View> && bidirectional_range<_View> && common_range<_View>;
template <class _View>
concept __slide_caches_first = !__slide_caches_nothing<_View> && !__slide_caches_last<_View>;

template <forward_range _View>
  requires view<_View>
class slide_view : public view_interface<slide_view<_View>> {
  template <bool _Const>
  class __iterator;
  class __sentinel;
  struct __nothing {};

  _View __base_;
  range_difference_t<_View> __count_;
  // Finding the first or the last window takes time, so it happens once.
  _LIBCPP_NO_UNIQUE_ADDRESS
  conditional_t<__slide_caches_nothing<_View>, __nothing, __non_propagating_cache<iterator_t<_View>>> __cached_;

public:
  constexpr explicit slide_view(_View __base, range_difference_t<_View> __count)
      : __base_(std::move(__base)), __count_(__count) {
    _LIBCPP_ASSERT_ARGUMENT_WITHIN_DOMAIN(__count > 0, "The size of a window must be greater than 0");
  }

  constexpr _View base() const&
    requires copy_constructible<_View>
  {
    return __base_;
  }
  constexpr _View base() && { return std::move(__base_); }

  constexpr auto begin()
    requires(!(__simple_view<_View> && __slide_caches_nothing<const _View>))
  {
    if constexpr (__slide_caches_first<_View>) {
      if (!__cached_.__has_value())
        __cached_.__emplace(ranges::next(ranges::begin(__base_), __count_ - 1, ranges::end(__base_)));
      return __iterator<false>(ranges::begin(__base_), *__cached_, __count_);
    } else
      return __iterator<false>(ranges::begin(__base_), __count_);
  }
  constexpr auto begin() const
    requires __slide_caches_nothing<const _View>
  {
    return __iterator<true>(ranges::begin(__base_), __count_);
  }

  constexpr auto end()
    requires(!(__simple_view<_View> && __slide_caches_nothing<const _View>))
  {
    if constexpr (__slide_caches_nothing<_View>)
      return __iterator<false>(ranges::begin(__base_) + range_difference_t<_View>(size()), __count_);
    else if constexpr (__slide_caches_last<_View>) {
      if (!__cached_.__has_value())
        __cached_.__emplace(ranges::prev(ranges::end(__base_), __count_ - 1, ranges::begin(__base_)));
      return __iterator<false>(*__cached_, __count_);
    } else if constexpr (common_range<_View>)
      return __iterator<false>(ranges::end(__base_), ranges::end(__base_), __count_);
    else
      return __sentinel(ranges::end(__base_));
  }
  constexpr auto end() const
    requires __slide_caches_nothing<const _View>
  {
    return begin() + range_difference_t<const _View>(size());
  }

  constexpr auto size()
    requires sized_range<_View>
  {
    return __size(__base_);
  }
  constexpr auto size() const
    requires sized_range<const _View>
  {
    return __size(__base_);
  }

private:
  template <class _Base>
  constexpr auto __size(_Base& __base) const {
    auto __windows = ranges::distance(__base) - __count_ + 1;
    return std::__to_unsigned_like(__windows < 0 ? decltype(__windows)(0) : __windows);
  }
};

template <class _Range>
slide_view(_Range&&, range_difference_t<_Range>) -> slide_view<views::all_t<_Range>>;

template <forward_range _View>
  requires view<_View>
template <bool _Const>
class slide_view<_View>::__iterator {
  friend slide_view;
  friend __sentinel;
  using _Base = __maybe_const<_Const, _View>;
  static constexpr bool __knows_last = __slide_caches_first<_Base>;

  struct __nothing {};
  iterator_t<_Base> __current_ = iterator_t<_Base>();
  _LIBCPP_NO_UNIQUE_ADDRESS conditional_t<__knows_last, iterator_t<_Base>, __nothing> __last_ = {};
  range_difference_t<_Base> __count_                                                          = 0;

  constexpr __iterator(iterator_t<_Base> __current, range_difference_t<_Base> __count)
    requires(!__knows_last)
      : __current_(__current), __count_(__count) {}
  constexpr __iterator(iterator_t<_Base> __current, iterator_t<_Base> __last, range_difference_t<_Base> __count)
    requires __knows_last
      : __current_(__current), __last_(__last), __count_(__count) {}

public:
  using iterator_category = input_iterator_tag;
  using iterator_concept =
      conditional_t<random_access_range<_Base>,
                    random_access_iterator_tag,
                    conditional_t<bidirectional_range<_Base>, bidirectional_iterator_tag, forward_iterator_tag>>;
  using value_type      = decltype(views::counted(__current_, __count_));
  using difference_type = range_difference_t<_Base>;

  __iterator() = default;
  constexpr __iterator(__iterator<!_Const> __other)
    requires _Const && convertible_to<iterator_t<_View>, iterator_t<_Base>>
      : __current_(std::move(__other.__current_)), __count_(__other.__count_) {}

  constexpr auto operator*() const { return views::counted(__current_, __count_); }
  constexpr auto operator[](difference_type __n) const
    requires random_access_range<_Base>
  {
    return views::counted(__current_ + __n, __count_);
  }

  constexpr __iterator& operator++() {
    ++__current_;
    if constexpr (__knows_last)
      ++__last_;
    return *this;
  }
  constexpr __iterator operator++(int) {
    auto __before = *this;
    ++*this;
    return __before;
  }
  constexpr __iterator& operator--()
    requires bidirectional_range<_Base>
  {
    --__current_;
    if constexpr (__knows_last)
      --__last_;
    return *this;
  }
  constexpr __iterator operator--(int)
    requires bidirectional_range<_Base>
  {
    auto __before = *this;
    --*this;
    return __before;
  }
  constexpr __iterator& operator+=(difference_type __n)
    requires random_access_range<_Base>
  {
    __current_ += __n;
    if constexpr (__knows_last)
      __last_ += __n;
    return *this;
  }
  constexpr __iterator& operator-=(difference_type __n)
    requires random_access_range<_Base>
  {
    return *this += -__n;
  }

  friend constexpr bool operator==(const __iterator& __a, const __iterator& __b) {
    if constexpr (__knows_last)
      return __a.__last_ == __b.__last_;
    else
      return __a.__current_ == __b.__current_;
  }
  friend constexpr bool operator<(const __iterator& __a, const __iterator& __b)
    requires random_access_range<_Base>
  {
    return __a.__current_ < __b.__current_;
  }
  friend constexpr bool operator>(const __iterator& __a, const __iterator& __b)
    requires random_access_range<_Base>
  {
    return __b < __a;
  }
  friend constexpr bool operator<=(const __iterator& __a, const __iterator& __b)
    requires random_access_range<_Base>
  {
    return !(__b < __a);
  }
  friend constexpr bool operator>=(const __iterator& __a, const __iterator& __b)
    requires random_access_range<_Base>
  {
    return !(__a < __b);
  }
  friend constexpr auto operator<=>(const __iterator& __a, const __iterator& __b)
    requires random_access_range<_Base> && three_way_comparable<iterator_t<_Base>>
  {
    return __a.__current_ <=> __b.__current_;
  }
  friend constexpr __iterator operator+(__iterator __it, difference_type __n)
    requires random_access_range<_Base>
  {
    return __it += __n;
  }
  friend constexpr __iterator operator+(difference_type __n, __iterator __it)
    requires random_access_range<_Base>
  {
    return __it += __n;
  }
  friend constexpr __iterator operator-(__iterator __it, difference_type __n)
    requires random_access_range<_Base>
  {
    return __it -= __n;
  }
  friend constexpr difference_type operator-(const __iterator& __a, const __iterator& __b)
    requires sized_sentinel_for<iterator_t<_Base>, iterator_t<_Base>>
  {
    if constexpr (__knows_last)
      return __a.__last_ - __b.__last_;
    else
      return __a.__current_ - __b.__current_;
  }

private:
  template <bool>
  friend class __iterator;
};

template <forward_range _View>
  requires view<_View>
class slide_view<_View>::__sentinel {
  friend slide_view;
  sentinel_t<_View> __end_ = sentinel_t<_View>();
  constexpr explicit __sentinel(sentinel_t<_View> __end) : __end_(__end) {}

public:
  __sentinel() = default;
  friend constexpr bool operator==(const __iterator<false>& __it, const __sentinel& __end) {
    return __end.__reached(__it);
  }
  friend constexpr range_difference_t<_View> operator-(const __iterator<false>& __it, const __sentinel& __end)
    requires sized_sentinel_for<sentinel_t<_View>, iterator_t<_View>>
  {
    return -__end.__left(__it);
  }
  friend constexpr range_difference_t<_View> operator-(const __sentinel& __end, const __iterator<false>& __it)
    requires sized_sentinel_for<sentinel_t<_View>, iterator_t<_View>>
  {
    return __end.__left(__it);
  }

private:
  constexpr bool __reached(const __iterator<false>& __it) const { return __it.__last_ == __end_; }
  constexpr auto __left(const __iterator<false>& __it) const { return __end_ - __it.__last_; }
};

template <class _View>
inline constexpr bool enable_borrowed_range<slide_view<_View>> = enable_borrowed_range<_View>;

namespace views {
namespace __slide {
struct __fn {
  template <viewable_range _Range>
  constexpr auto operator()(_Range&& __range, range_difference_t<_Range> __count) const
      -> decltype(slide_view(std::forward<_Range>(__range), __count)) {
    return slide_view(std::forward<_Range>(__range), __count);
  }
  template <class _Count>
  constexpr auto operator()(_Count&& __count) const {
    return __pipeable(std::__bind_back(*this, std::forward<_Count>(__count)));
  }
};
} // namespace __slide

inline namespace __cpo {
inline constexpr auto slide = __slide::__fn{};
} // namespace __cpo
} // namespace views
} // namespace ranges

_LIBCPP_END_NAMESPACE_STD

_LIBCPP_POP_MACROS

#endif
