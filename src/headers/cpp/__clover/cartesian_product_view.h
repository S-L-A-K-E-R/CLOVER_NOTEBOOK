// std::views::cartesian_product of C++23, written for Clover Notebook.
// https://en.cppreference.com/w/cpp/ranges/cartesian_product_view
#pragma once
#include <__config>
#include <__ranges/single_view.h>
#include <__clover/ranges_parts.h>

#pragma GCC system_header

#if _LIBCPP_STD_VER >= 23

_LIBCPP_PUSH_MACROS
#include <__undef_macros>

_LIBCPP_BEGIN_NAMESPACE_STD

namespace ranges {

template <bool _Const, class _First, class... _Views>
concept __product_random_access =
    (random_access_range<__maybe_const<_Const, _First>> && ... &&
     (random_access_range<__maybe_const<_Const, _Views>> && sized_range<__maybe_const<_Const, _Views>>));
template <class _Range>
concept __product_common_arg = common_range<_Range> || (sized_range<_Range> && random_access_range<_Range>);
template <bool _Const, class _First, class... _Views>
concept __product_bidirectional =
    (bidirectional_range<__maybe_const<_Const, _First>> && ... &&
     (bidirectional_range<__maybe_const<_Const, _Views>> && __product_common_arg<__maybe_const<_Const, _Views>>));
template <class... _Views>
concept __product_sized = (sized_range<_Views> && ...);

template <input_range _First, forward_range... _Views>
  requires(view<_First> && ... && view<_Views>)
class cartesian_product_view : public view_interface<cartesian_product_view<_First, _Views...>> {
  template <bool _Const>
  class __iterator;

  tuple<_First, _Views...> __bases_;

public:
  constexpr cartesian_product_view() = default;
  constexpr explicit cartesian_product_view(_First __first, _Views... __others)
      : __bases_(std::move(__first), std::move(__others)...) {}

  constexpr __iterator<false> begin()
    requires(!__simple_view<_First> || ... || !__simple_view<_Views>)
  {
    return __iterator<false>(*this, __starts(__bases_));
  }
  constexpr __iterator<true> begin() const
    requires(range<const _First> && ... && range<const _Views>)
  {
    return __iterator<true>(*this, __starts(__bases_));
  }
  constexpr __iterator<false> end()
    requires((!__simple_view<_First> || ... || !__simple_view<_Views>) && __product_common_arg<_First>)
  {
    return __iterator<false>(*this, __ends(__bases_));
  }
  constexpr __iterator<true> end() const
    requires __product_common_arg<const _First>
  {
    return __iterator<true>(*this, __ends(__bases_));
  }
  constexpr default_sentinel_t end() const noexcept { return default_sentinel; }

  constexpr auto size()
    requires __product_sized<_First, _Views...>
  {
    return __product(__bases_);
  }
  constexpr auto size() const
    requires __product_sized<const _First, const _Views...>
  {
    return __product(__bases_);
  }

private:
  static constexpr auto __starts(auto& __bases) {
    return std::apply(
        [](auto&... __each) { return tuple<iterator_t<remove_reference_t<decltype(__each)>>...>(ranges::begin(__each)...); },
        __bases);
  }
  template <class _Range>
  static constexpr auto __end_of(_Range& __range) {
    if constexpr (common_range<_Range>)
      return ranges::end(__range);
    else
      return ranges::begin(__range) + ranges::distance(__range);
  }
  // The end is where only the first range has ended. If another one is empty,
  // there is nothing, and the end is the beginning.
  static constexpr auto __ends(auto& __bases) {
    auto __at          = __starts(__bases);
    const bool __empty = [&]<size_t... _Is>(index_sequence<_Is...>) {
      return (ranges::empty(std::get<_Is + 1>(__bases)) || ...);
    }(make_index_sequence<sizeof...(_Views)>());
    if (!__empty)
      std::get<0>(__at) = __end_of(std::get<0>(__bases));
    return __at;
  }
  static constexpr auto __product(auto& __bases) {
    return std::apply(
        [](auto&... __each) {
          using _Size = common_type_t<size_t, range_size_t<remove_reference_t<decltype(__each)>>...>;
          return (static_cast<_Size>(ranges::size(__each)) * ...);
        },
        __bases);
  }
};

template <class... _Ranges>
cartesian_product_view(_Ranges&&...) -> cartesian_product_view<views::all_t<_Ranges>...>;

template <input_range _First, forward_range... _Views>
  requires(view<_First> && ... && view<_Views>)
template <bool _Const>
class cartesian_product_view<_First, _Views...>::__iterator {
  friend cartesian_product_view;
  template <bool>
  friend class __iterator;
  using _Parent    = __maybe_const<_Const, cartesian_product_view>;
  using _Iterators = tuple<iterator_t<__maybe_const<_Const, _First>>, iterator_t<__maybe_const<_Const, _Views>>...>;
  static constexpr size_t __last_index = sizeof...(_Views);
  static constexpr bool __sized_rest   = (sized_range<__maybe_const<_Const, _Views>> && ...);

  _Parent* __parent_ = nullptr;
  _Iterators __at_;

  constexpr __iterator(_Parent& __parent, _Iterators __at)
      : __parent_(std::addressof(__parent)), __at_(std::move(__at)) {}

public:
  using iterator_category = input_iterator_tag;
  using iterator_concept  = conditional_t<
       __product_random_access<_Const, _First, _Views...>,
       random_access_iterator_tag,
       conditional_t<__product_bidirectional<_Const, _First, _Views...>,
                     bidirectional_iterator_tag,
                     conditional_t<forward_range<__maybe_const<_Const, _First>>, forward_iterator_tag, input_iterator_tag>>>;
  using value_type =
      tuple<range_value_t<__maybe_const<_Const, _First>>, range_value_t<__maybe_const<_Const, _Views>>...>;
  using reference =
      tuple<range_reference_t<__maybe_const<_Const, _First>>, range_reference_t<__maybe_const<_Const, _Views>>...>;
  using difference_type = common_type_t<ptrdiff_t,
                                        range_difference_t<__maybe_const<_Const, _First>>,
                                        range_difference_t<__maybe_const<_Const, _Views>>...>;

  __iterator() = default;
  constexpr __iterator(__iterator<!_Const> __other)
    requires _Const && (convertible_to<iterator_t<_First>, iterator_t<const _First>> && ... &&
                        convertible_to<iterator_t<_Views>, iterator_t<const _Views>>)
      : __parent_(__other.__parent_), __at_(std::move(__other.__at_)) {}

  constexpr reference operator*() const {
    return std::apply([](const auto&... __each) { return reference(*__each...); }, __at_);
  }
  constexpr reference operator[](difference_type __n) const
    requires __product_random_access<_Const, _First, _Views...>
  {
    return *(*this + __n);
  }

  constexpr __iterator& operator++() {
    __next();
    return *this;
  }
  constexpr void operator++(int) { ++*this; }
  constexpr __iterator operator++(int)
    requires forward_range<__maybe_const<_Const, _First>>
  {
    auto __before = *this;
    ++*this;
    return __before;
  }
  constexpr __iterator& operator--()
    requires __product_bidirectional<_Const, _First, _Views...>
  {
    __previous();
    return *this;
  }
  constexpr __iterator operator--(int)
    requires __product_bidirectional<_Const, _First, _Views...>
  {
    auto __before = *this;
    --*this;
    return __before;
  }
  constexpr __iterator& operator+=(difference_type __n)
    requires __product_random_access<_Const, _First, _Views...>
  {
    __advance(__n);
    return *this;
  }
  constexpr __iterator& operator-=(difference_type __n)
    requires __product_random_access<_Const, _First, _Views...>
  {
    return *this += -__n;
  }

  friend constexpr bool operator==(const __iterator& __a, const __iterator& __b)
    requires equality_comparable<iterator_t<__maybe_const<_Const, _First>>>
  {
    return __a.__at_ == __b.__at_;
  }
  friend constexpr bool operator==(const __iterator& __it, default_sentinel_t) { return __it.__done(); }
  friend constexpr auto operator<=>(const __iterator& __a, const __iterator& __b)
    requires __product_random_access<_Const, _First, _Views...>
  {
    return __a.__at_ <=> __b.__at_;
  }
  friend constexpr __iterator operator+(__iterator __it, difference_type __n)
    requires __product_random_access<_Const, _First, _Views...>
  {
    return __it += __n;
  }
  friend constexpr __iterator operator+(difference_type __n, __iterator __it)
    requires __product_random_access<_Const, _First, _Views...>
  {
    return __it += __n;
  }
  friend constexpr __iterator operator-(__iterator __it, difference_type __n)
    requires __product_random_access<_Const, _First, _Views...>
  {
    return __it -= __n;
  }
  friend constexpr difference_type operator-(const __iterator& __a, const __iterator& __b)
    requires(__sized_rest && sized_sentinel_for<iterator_t<__maybe_const<_Const, _First>>,
                                                iterator_t<__maybe_const<_Const, _First>>>)
  {
    return __a.__distance(__b.__at_);
  }
  friend constexpr difference_type operator-(const __iterator& __it, default_sentinel_t)
    requires(__sized_rest && sized_sentinel_for<sentinel_t<__maybe_const<_Const, _First>>,
                                                iterator_t<__maybe_const<_Const, _First>>>)
  {
    return -__it.__rest();
  }
  friend constexpr difference_type operator-(default_sentinel_t, const __iterator& __it)
    requires(__sized_rest && sized_sentinel_for<sentinel_t<__maybe_const<_Const, _First>>,
                                                iterator_t<__maybe_const<_Const, _First>>>)
  {
    return __it.__rest();
  }

  friend constexpr auto iter_move(const __iterator& __it) {
    return std::apply(
        [](const auto&... __each) {
          return tuple<iter_rvalue_reference_t<remove_cvref_t<decltype(__each)>>...>(ranges::iter_move(__each)...);
        },
        __it.__at_);
  }
  friend constexpr void iter_swap(const __iterator& __a, const __iterator& __b)
    requires(indirectly_swappable<iterator_t<__maybe_const<_Const, _First>>> && ... &&
             indirectly_swappable<iterator_t<__maybe_const<_Const, _Views>>>)
  {
    [&]<size_t... _Is>(index_sequence<_Is...>) {
      (ranges::iter_swap(std::get<_Is>(__a.__at_), std::get<_Is>(__b.__at_)), ...);
    }(make_index_sequence<__last_index + 1>());
  }

private:
  constexpr bool __done() const {
    return [&]<size_t... _Is>(index_sequence<_Is...>) {
      return ((std::get<_Is>(__at_) == ranges::end(std::get<_Is>(__parent_->__bases_))) || ...);
    }(make_index_sequence<__last_index + 1>());
  }
  template <size_t _Index = __last_index>
  constexpr void __next() {
    auto& __here = std::get<_Index>(__at_);
    ++__here;
    if constexpr (_Index > 0)
      if (auto& __base = std::get<_Index>(__parent_->__bases_); __here == ranges::end(__base)) {
        __here = ranges::begin(__base);
        __next<_Index - 1>();
      }
  }
  template <size_t _Index = __last_index>
  constexpr void __previous() {
    auto& __here = std::get<_Index>(__at_);
    if constexpr (_Index > 0)
      if (auto& __base = std::get<_Index>(__parent_->__bases_); __here == ranges::begin(__base)) {
        __here = __end_of(__base);
        __previous<_Index - 1>();
      }
    --__here;
  }
  template <size_t _Index = __last_index>
  constexpr void __advance(difference_type __n) {
    auto& __here = std::get<_Index>(__at_);
    if constexpr (_Index == 0)
      __here += static_cast<iter_difference_t<remove_reference_t<decltype(__here)>>>(__n);
    else if (__n != 0) {
      auto& __base     = std::get<_Index>(__parent_->__bases_);
      const auto __size = static_cast<difference_type>(ranges::size(__base));
      const auto __sum  = static_cast<difference_type>(__here - ranges::begin(__base)) + __n;
      auto __carry      = __sum / __size;
      auto __offset     = __sum % __size;
      if (__offset < 0) {
        __offset += __size;
        --__carry;
      }
      __here = ranges::begin(__base) + static_cast<iter_difference_t<remove_reference_t<decltype(__here)>>>(__offset);
      __advance<_Index - 1>(__carry);
    }
  }
  // How far this is from the other place, counting the last range the fastest.
  constexpr difference_type __distance(const auto& __other) const {
    difference_type __sum = 0;
    [&]<size_t... _Is>(index_sequence<_Is...>) {
      ((__sum = __sum * __size_of<_Is>() +
                static_cast<difference_type>(std::get<_Is>(__at_) - std::get<_Is>(__other))),
       ...);
    }(make_index_sequence<__last_index + 1>());
    return __sum;
  }
  template <size_t _Index>
  constexpr difference_type __size_of() const {
    if constexpr (_Index == 0)
      return 1;
    else
      return static_cast<difference_type>(ranges::size(std::get<_Index>(__parent_->__bases_)));
  }
  constexpr difference_type __rest() const {
    if (__done())
      return 0;
    difference_type __sum = 0;
    [&]<size_t... _Is>(index_sequence<_Is...>) {
      ((__sum = __sum * __size_of<_Is>() +
                (_Is == 0 ? static_cast<difference_type>(ranges::end(std::get<0>(__parent_->__bases_)) - std::get<0>(__at_))
                          : -static_cast<difference_type>(ranges::distance(
                                ranges::begin(std::get<_Is>(__parent_->__bases_)), std::get<_Is>(__at_))))),
       ...);
    }(make_index_sequence<__last_index + 1>());
    return __sum;
  }
};

namespace views {
namespace __cartesian_product {
struct __fn {
  static constexpr auto operator()() noexcept { return views::single(tuple<>()); }
  template <class... _Ranges>
    requires(sizeof...(_Ranges) > 0)
  static constexpr auto operator()(_Ranges&&... __ranges)
      -> decltype(cartesian_product_view<views::all_t<_Ranges>...>(std::forward<_Ranges>(__ranges)...)) {
    return cartesian_product_view<views::all_t<_Ranges>...>(std::forward<_Ranges>(__ranges)...);
  }
};
} // namespace __cartesian_product

inline namespace __cpo {
inline constexpr auto cartesian_product = __cartesian_product::__fn{};
} // namespace __cpo
} // namespace views
} // namespace ranges

_LIBCPP_END_NAMESPACE_STD

_LIBCPP_POP_MACROS

#endif
