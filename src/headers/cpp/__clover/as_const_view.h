// std::views::as_const of C++23, written for Clover Notebook.
// https://en.cppreference.com/w/cpp/ranges/as_const_view
#pragma once
#include <__config>
#include <__clover/const_iterator.h>
#include <__clover/ranges_parts.h>

#pragma GCC system_header

#if _LIBCPP_STD_VER >= 23

_LIBCPP_PUSH_MACROS
#include <__undef_macros>

_LIBCPP_BEGIN_NAMESPACE_STD

namespace ranges {

template <class _Range>
concept constant_range = input_range<_Range> && __constant_iterator<iterator_t<_Range>>;

template <input_range _Range>
using const_iterator_t = std::const_iterator<iterator_t<_Range>>;
template <range _Range>
using const_sentinel_t = std::const_sentinel<sentinel_t<_Range>>;
template <range _Range>
using range_const_reference_t = iter_const_reference_t<iterator_t<_Range>>;

template <view _View>
  requires input_range<_View>
class as_const_view : public view_interface<as_const_view<_View>> {
  _LIBCPP_NO_UNIQUE_ADDRESS _View __base_ = _View();

public:
  as_const_view()
    requires default_initializable<_View>
  = default;
  constexpr explicit as_const_view(_View __base) : __base_(std::move(__base)) {}

  constexpr _View base() const&
    requires copy_constructible<_View>
  {
    return __base_;
  }
  constexpr _View base() && { return std::move(__base_); }

  constexpr auto begin()
    requires(!__simple_view<_View>)
  {
    return const_iterator_t<_View>(ranges::begin(__base_));
  }
  constexpr auto begin() const
    requires range<const _View>
  {
    return const_iterator_t<const _View>(ranges::begin(__base_));
  }
  constexpr auto end()
    requires(!__simple_view<_View>)
  {
    return const_sentinel_t<_View>(ranges::end(__base_));
  }
  constexpr auto end() const
    requires range<const _View>
  {
    return const_sentinel_t<const _View>(ranges::end(__base_));
  }

  constexpr auto size()
    requires sized_range<_View>
  {
    return ranges::size(__base_);
  }
  constexpr auto size() const
    requires sized_range<const _View>
  {
    return ranges::size(__base_);
  }
};

template <class _Range>
as_const_view(_Range&&) -> as_const_view<views::all_t<_Range>>;

template <class _View>
inline constexpr bool enable_borrowed_range<as_const_view<_View>> = enable_borrowed_range<_View>;

namespace views {
namespace __as_const {
template <class>
inline constexpr bool __is_empty_view = false;
template <class _Item>
inline constexpr bool __is_empty_view<empty_view<_Item>> = true;
template <class>
inline constexpr bool __is_span = false;
template <class _Item, size_t _Extent>
inline constexpr bool __is_span<span<_Item, _Extent>> = true;
template <class>
inline constexpr bool __is_ref_view = false;
template <class _Range>
inline constexpr bool __is_ref_view<ref_view<_Range>> = constant_range<const _Range>;

struct __fn : __range_adaptor_closure<__fn> {
  template <viewable_range _Range>
  static constexpr auto operator()(_Range&& __range)
    requires input_range<_Range>
  {
    using _Base = remove_cvref_t<_Range>;
    if constexpr (constant_range<views::all_t<_Range>>)
      return views::all(std::forward<_Range>(__range));
    else if constexpr (__is_empty_view<_Base>)
      return empty_view<const range_value_t<_Base>>();
    else if constexpr (__is_span<_Base>)
      return span<const typename _Base::element_type, _Base::extent>(__range);
    else if constexpr (__is_ref_view<_Base>)
      return ref_view(std::as_const(__range.base()));
    else if constexpr (is_lvalue_reference_v<_Range> && constant_range<const _Base> && !view<_Base>)
      return ref_view(std::as_const(__range));
    else
      return as_const_view(std::forward<_Range>(__range));
  }
};
} // namespace __as_const

inline namespace __cpo {
inline constexpr auto as_const = __as_const::__fn{};
} // namespace __cpo
} // namespace views
} // namespace ranges

_LIBCPP_END_NAMESPACE_STD

_LIBCPP_POP_MACROS

#endif
