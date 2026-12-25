// One form of std::move_only_function, such as R(Args...) const & noexcept.
// move_only_function.h includes this once for each.
template <class _Result, class... _Args>
class move_only_function<_Result(_Args...) _FN_CONST _FN_REF noexcept(_FN_NOEXCEPT)> {
  using __call = _Result (*)(const __move_only_storage&, _Args&&...) noexcept(_FN_NOEXCEPT);

  template <class _Object>
  static constexpr bool __callable =
      __move_only_callable<_FN_NOEXCEPT, _Result, _FN_CONST _Object _FN_REF, _Args...> &&
      __move_only_callable<_FN_NOEXCEPT, _Result, _FN_CONST _Object _FN_CALLED, _Args...>;

  __move_only_storage __storage_;
  __call __call_ = nullptr;

  template <class _Object, class... _Values>
  void __set(_Values&&... __values) {
    __storage_.template __emplace<_Object>(std::forward<_Values>(__values)...);
    __call_ = [](const __move_only_storage& __storage, _Args&&... __args) noexcept(_FN_NOEXCEPT) -> _Result {
      return std::invoke_r<_Result>(
          static_cast<_FN_CONST _Object _FN_CALLED>(__storage.template __get<_Object>()), std::forward<_Args>(__args)...);
    };
  }

public:
  using result_type = _Result;

  move_only_function() noexcept = default;
  move_only_function(nullptr_t) noexcept {}
  move_only_function(move_only_function&& __other) noexcept
      : __storage_(std::move(__other.__storage_)), __call_(std::exchange(__other.__call_, nullptr)) {}
  template <class _Fn, class _Object = decay_t<_Fn>>
    requires(!is_same_v<remove_cvref_t<_Fn>, move_only_function> && !__is_in_place_type_of<remove_cvref_t<_Fn>> &&
             __callable<_Object>)
  move_only_function(_Fn&& __fn) {
    static_assert(is_constructible_v<_Object, _Fn>);
    if constexpr (is_function_v<remove_pointer_t<_Object>> || is_member_pointer_v<_Object> ||
                  __is_move_only_function<_Object>)
      if (__fn == nullptr)
        return;
    __set<_Object>(std::forward<_Fn>(__fn));
  }
  template <class _Type, class... _Values, class _Object = decay_t<_Type>>
    requires(is_constructible_v<_Object, _Values...> && __callable<_Object>)
  explicit move_only_function(in_place_type_t<_Type>, _Values&&... __values) {
    static_assert(is_same_v<_Object, _Type>);
    __set<_Object>(std::forward<_Values>(__values)...);
  }
  template <class _Type, class _Item, class... _Values, class _Object = decay_t<_Type>>
    requires(is_constructible_v<_Object, initializer_list<_Item>&, _Values...> && __callable<_Object>)
  explicit move_only_function(in_place_type_t<_Type>, initializer_list<_Item> __items, _Values&&... __values) {
    static_assert(is_same_v<_Object, _Type>);
    __set<_Object>(__items, std::forward<_Values>(__values)...);
  }

  move_only_function& operator=(move_only_function&& __other) noexcept {
    if (this != std::addressof(__other)) {
      std::destroy_at(this);
      std::construct_at(this, std::move(__other));
    }
    return *this;
  }
  move_only_function& operator=(nullptr_t) noexcept {
    __storage_.__reset();
    __call_ = nullptr;
    return *this;
  }
  template <class _Fn>
    requires is_constructible_v<move_only_function, _Fn>
  move_only_function& operator=(_Fn&& __fn) {
    move_only_function(std::forward<_Fn>(__fn)).swap(*this);
    return *this;
  }

  explicit operator bool() const noexcept { return __call_; }
  _Result operator()(_Args... __args) _FN_CONST _FN_REF noexcept(_FN_NOEXCEPT) {
    _LIBCPP_ASSERT_NON_NULL(__call_ != nullptr, "A move_only_function without a function was called.");
    return __call_(__storage_, std::forward<_Args>(__args)...);
  }

  void swap(move_only_function& __other) noexcept {
    move_only_function __kept(std::move(__other));
    __other = std::move(*this);
    *this   = std::move(__kept);
  }
  friend void swap(move_only_function& __a, move_only_function& __b) noexcept { __a.swap(__b); }
  friend bool operator==(const move_only_function& __fn, nullptr_t) noexcept { return !__fn; }
};

#undef _FN_CONST
#undef _FN_REF
#undef _FN_CALLED
#undef _FN_NOEXCEPT
