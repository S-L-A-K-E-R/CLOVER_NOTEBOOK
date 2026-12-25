// std::views::chunk of C++23, written for Clover Notebook.
// https://en.cppreference.com/w/cpp/ranges/chunk_view
#pragma once
#include <__config>
#include <__algorithm/ranges_min.h>
#include <__clover/ranges_parts.h>

#pragma GCC system_header

#if _LIBCPP_STD_VER >= 23

_LIBCPP_PUSH_MACROS
#include <__undef_macros>

_LIBCPP_BEGIN_NAMESPACE_STD

namespace ranges {

template <view _View>
  requires input_range<_View>
class chunk_view;

// For elements that can only be read once, a chunk reads them from the view.
template <view _View>
  requires input_range<_View>
class chunk_view : public view_interface<chunk_view<_View>> {
  class __outer_iterator;
  class __inner_iterator;

  _View __base_;
  range_difference_t<_View> __count_;
  range_difference_t<_View> __left_ = 0;
  __non_propagating_cache<iterator_t<_View>> __current_;

public:
  constexpr explicit chunk_view(_View __base, range_difference_t<_View> __count)
      : __base_(std::move(__base)), __count_(__count) {
    _LIBCPP_ASSERT_ARGUMENT_WITHIN_DOMAIN(__count > 0, "The size of a chunk must be greater than 0");
  }

  constexpr _View base() const&
    requires copy_constructible<_View>
  {
    return __base_;
  }
  constexpr _View base() && { return std::move(__base_); }

  constexpr __outer_iterator begin() {
    __current_.__emplace(ranges::begin(__base_));
    __left_ = __count_;
    return __outer_iterator(*this);
  }
  constexpr default_sentinel_t end() const noexcept { return default_sentinel; }

  constexpr auto size()
    requires sized_range<_View>
  {
    return std::__to_unsigned_like(ranges::__div_ceil(ranges::distance(__base_), __count_));
  }
  constexpr auto size() const
    requires sized_range<const _View>
  {
    return std::__to_unsigned_like(ranges::__div_ceil(ranges::distance(__base_), __count_));
  }
};

template <class _Range>
chunk_view(_Range&&, range_difference_t<_Range>) -> chunk_view<views::all_t<_Range>>;

template <view _View>
  requires input_range<_View>
class chunk_view<_View>::__outer_iterator {
  friend chunk_view;
  chunk_view* __parent_;
  constexpr explicit __outer_iterator(chunk_view& __parent) : __parent_(std::addressof(__parent)) {}

public:
  using iterator_concept = input_iterator_tag;
  using difference_type  = range_difference_t<_View>;

  class value_type : public view_interface<value_type> {
    friend __outer_iterator;
    chunk_view* __parent_;
    constexpr explicit value_type(chunk_view& __parent) : __parent_(std::addressof(__parent)) {}

  public:
    constexpr __inner_iterator begin() const noexcept { return __inner_iterator(*__parent_); }
    constexpr default_sentinel_t end() const noexcept { return default_sentinel; }
    constexpr auto size() const
      requires sized_sentinel_for<sentinel_t<_View>, iterator_t<_View>>
    {
      return std::__to_unsigned_like(
          ranges::min(__parent_->__left_, ranges::end(__parent_->__base_) - *__parent_->__current_));
    }
  };

  __outer_iterator(__outer_iterator&&)            = default;
  __outer_iterator& operator=(__outer_iterator&&) = default;

  constexpr value_type operator*() const { return value_type(*__parent_); }
  constexpr __outer_iterator& operator++() {
    ranges::advance(*__parent_->__current_, __parent_->__left_, ranges::end(__parent_->__base_));
    __parent_->__left_ = __parent_->__count_;
    return *this;
  }
  constexpr void operator++(int) { ++*this; }

  friend constexpr bool operator==(const __outer_iterator& __it, default_sentinel_t) { return __it.__done(); }
  friend constexpr difference_type operator-(default_sentinel_t, const __outer_iterator& __it)
    requires sized_sentinel_for<sentinel_t<_View>, iterator_t<_View>>
  {
    return __it.__rest();
  }
  friend constexpr difference_type operator-(const __outer_iterator& __it, default_sentinel_t)
    requires sized_sentinel_for<sentinel_t<_View>, iterator_t<_View>>
  {
    return -__it.__rest();
  }

private:
  constexpr bool __done() const {
    return *__parent_->__current_ == ranges::end(__parent_->__base_) && __parent_->__left_ != 0;
  }
  constexpr difference_type __rest() const {
    const auto __distance = ranges::end(__parent_->__base_) - *__parent_->__current_;
    if (__distance < __parent_->__left_)
      return __distance == 0 ? 0 : 1;
    return ranges::__div_ceil(__distance - __parent_->__left_, __parent_->__count_) + 1;
  }
};

template <view _View>
  requires input_range<_View>
class chunk_view<_View>::__inner_iterator {
  friend chunk_view;
  chunk_view* __parent_;
  constexpr explicit __inner_iterator(chunk_view& __parent) noexcept : __parent_(std::addressof(__parent)) {}

public:
  using iterator_concept = input_iterator_tag;
  using difference_type  = range_difference_t<_View>;
  using value_type       = range_value_t<_View>;

  __inner_iterator(__inner_iterator&&)            = default;
  __inner_iterator& operator=(__inner_iterator&&) = default;

  constexpr const iterator_t<_View>& base() const& { return *__parent_->__current_; }
  constexpr range_reference_t<_View> operator*() const { return **__parent_->__current_; }
  constexpr __inner_iterator& operator++() {
    ++*__parent_->__current_;
    if (*__parent_->__current_ == ranges::end(__parent_->__base_))
      __parent_->__left_ = 0;
    else
      --__parent_->__left_;
    return *this;
  }
  constexpr void operator++(int) { ++*this; }

  friend constexpr bool operator==(const __inner_iterator& __it, default_sentinel_t) {
    return __it.__left() == 0;
  }
  friend constexpr difference_type operator-(default_sentinel_t, const __inner_iterator& __it)
    requires sized_sentinel_for<sentinel_t<_View>, iterator_t<_View>>
  {
    return __it.__rest();
  }
  friend constexpr difference_type operator-(const __inner_iterator& __it, default_sentinel_t)
    requires sized_sentinel_for<sentinel_t<_View>, iterator_t<_View>>
  {
    return -__it.__rest();
  }
  friend constexpr range_rvalue_reference_t<_View>
  iter_move(const __inner_iterator& __it) noexcept(noexcept(ranges::iter_move(__it.base()))) {
    return ranges::iter_move(__it.base());
  }
  friend constexpr void iter_swap(const __inner_iterator& __a, const __inner_iterator& __b)
    requires indirectly_swappable<iterator_t<_View>>
  {
    ranges::iter_swap(__a.base(), __b.base());
  }

private:
  constexpr difference_type __left() const { return __parent_->__left_; }
  constexpr difference_type __rest() const {
    return ranges::min(__parent_->__left_, ranges::end(__parent_->__base_) - *__parent_->__current_);
  }
};

template <view _View>
  requires forward_range<_View>
class chunk_view<_View> : public view_interface<chunk_view<_View>> {
  template <bool _Const>
  class __iterator;

  _View __base_;
  range_difference_t<_View> __count_;

public:
  constexpr explicit chunk_view(_View __base, range_difference_t<_View> __count)
      : __base_(std::move(__base)), __count_(__count) {
    _LIBCPP_ASSERT_ARGUMENT_WITHIN_DOMAIN(__count > 0, "The size of a chunk must be greater than 0");
  }

  constexpr _View base() const&
    requires copy_constructible<_View>
  {
    return __base_;
  }
  constexpr _View base() && { return std::move(__base_); }

  constexpr auto begin()
    requires(!__simple_view<_View>)
  {
    return __iterator<false>(__base_, __count_, ranges::begin(__base_));
  }
  constexpr auto begin() const
    requires forward_range<const _View>
  {
    return __iterator<true>(__base_, __count_, ranges::begin(__base_));
  }
  constexpr auto end()
    requires(!__simple_view<_View>)
  {
    return __end_of<false>(__base_);
  }
  constexpr auto end() const
    requires forward_range<const _View>
  {
    return __end_of<true>(__base_);
  }

  constexpr auto size()
    requires sized_range<_View>
  {
    return std::__to_unsigned_like(ranges::__div_ceil(ranges::distance(__base_), __count_));
  }
  constexpr auto size() const
    requires sized_range<const _View>
  {
    return std::__to_unsigned_like(ranges::__div_ceil(ranges::distance(__base_), __count_));
  }

private:
  template <bool _Const, class _Base>
  constexpr auto __end_of(_Base& __base) const {
    if constexpr (common_range<_Base> && sized_range<_Base>)
      return __iterator<_Const>(
          __base, __count_, ranges::end(__base), (__count_ - ranges::distance(__base) % __count_) % __count_);
    else if constexpr (common_range<_Base> && !bidirectional_range<_Base>)
      return __iterator<_Const>(__base, __count_, ranges::end(__base));
    else
      return default_sentinel;
  }
};

template <view _View>
  requires forward_range<_View>
template <bool _Const>
class chunk_view<_View>::__iterator {
  friend chunk_view;
  template <bool>
  friend class __iterator;
  using _Base = __maybe_const<_Const, _View>;

  iterator_t<_Base> __current_         = iterator_t<_Base>();
  sentinel_t<_Base> __end_             = sentinel_t<_Base>();
  range_difference_t<_Base> __count_   = 0;
  // How many elements the last chunk lacks, at the end.
  range_difference_t<_Base> __missing_ = 0;

  constexpr __iterator(_Base& __base,
                       range_difference_t<_Base> __count,
                       iterator_t<_Base> __current,
                       range_difference_t<_Base> __missing = 0)
      : __current_(__current), __end_(ranges::end(__base)), __count_(__count), __missing_(__missing) {}

public:
  using iterator_category = input_iterator_tag;
  using iterator_concept =
      conditional_t<random_access_range<_Base>,
                    random_access_iterator_tag,
                    conditional_t<bidirectional_range<_Base>, bidirectional_iterator_tag, forward_iterator_tag>>;
  using value_type      = decltype(views::take(subrange(__current_, __end_), __count_));
  using difference_type = range_difference_t<_Base>;

  __iterator() = default;
  constexpr __iterator(__iterator<!_Const> __other)
    requires _Const && convertible_to<iterator_t<_View>, iterator_t<_Base>> &&
                 convertible_to<sentinel_t<_View>, sentinel_t<_Base>>
      : __current_(std::move(__other.__current_)),
        __end_(std::move(__other.__end_)),
        __count_(__other.__count_),
        __missing_(__other.__missing_) {}

  constexpr iterator_t<_Base> base() const { return __current_; }
  constexpr value_type operator*() const { return views::take(subrange(__current_, __end_), __count_); }
  constexpr value_type operator[](difference_type __n) const
    requires random_access_range<_Base>
  {
    return *(*this + __n);
  }

  constexpr __iterator& operator++() {
    __missing_ = ranges::advance(__current_, __count_, __end_);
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
    ranges::advance(__current_, __missing_ - __count_);
    __missing_ = 0;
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
    if (__n > 0) {
      ranges::advance(__current_, __count_ * (__n - 1));
      __missing_ = ranges::advance(__current_, __count_, __end_);
    } else if (__n < 0) {
      ranges::advance(__current_, __count_ * __n + __missing_);
      __missing_ = 0;
    }
    return *this;
  }
  constexpr __iterator& operator-=(difference_type __n)
    requires random_access_range<_Base>
  {
    return *this += -__n;
  }

  friend constexpr bool operator==(const __iterator& __a, const __iterator& __b) {
    return __a.__current_ == __b.__current_;
  }
  friend constexpr bool operator==(const __iterator& __it, default_sentinel_t) { return __it.__current_ == __it.__end_; }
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
    return (__a.__current_ - __b.__current_ + __a.__missing_ - __b.__missing_) / __a.__count_;
  }
  friend constexpr difference_type operator-(default_sentinel_t, const __iterator& __it)
    requires sized_sentinel_for<sentinel_t<_Base>, iterator_t<_Base>>
  {
    return ranges::__div_ceil(__it.__end_ - __it.__current_, __it.__count_);
  }
  friend constexpr difference_type operator-(const __iterator& __it, default_sentinel_t __end)
    requires sized_sentinel_for<sentinel_t<_Base>, iterator_t<_Base>>
  {
    return -(__end - __it);
  }
};

template <class _View>
inline constexpr bool enable_borrowed_range<chunk_view<_View>> = enable_borrowed_range<_View> && forward_range<_View>;

namespace views {
namespace __chunk {
struct __fn {
  template <viewable_range _Range>
  constexpr auto operator()(_Range&& __range, range_difference_t<_Range> __count) const
      -> decltype(chunk_view(std::forward<_Range>(__range), __count)) {
    return chunk_view(std::forward<_Range>(__range), __count);
  }
  template <class _Count>
  constexpr auto operator()(_Count&& __count) const {
    return __pipeable(std::__bind_back(*this, std::forward<_Count>(__count)));
  }
};
} // namespace __chunk

inline namespace __cpo {
inline constexpr auto chunk = __chunk::__fn{};
} // namespace __cpo
} // namespace views
} // namespace ranges

_LIBCPP_END_NAMESPACE_STD

_LIBCPP_POP_MACROS

#endif
