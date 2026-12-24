#include <type_traits>
#include <functional>
#include <string>
using namespace std;

/* Each trait has a class with a value and, since C++17, a short form in _v. */
#define TRAIT(name, ...) (name<__VA_ARGS__>::value && name##_v<__VA_ARGS__>)
#define NOT(name, ...) (!name<__VA_ARGS__>::value && !name##_v<__VA_ARGS__>)
#define TYPE(name, result, ...) (is_same_v<typename name<__VA_ARGS__>::type, result> && is_same_v<name##_t<__VA_ARGS__>, result>)

struct Plain { int x; };
struct Empty {};
struct Shape { virtual ~Shape() {} virtual void draw() = 0; };
struct Last final : Empty {};
struct Fixed { const int x; Fixed(int x) : x(x) {} Fixed(const Fixed &other) : x(other.x) {} ~Fixed() noexcept(false) {} };
struct Virtual : virtual Empty {};
union Either { int a; float b; };
enum Old { one };
enum class New : short { one };

CHECK("integral_constant, bool_constant, true_type, false_type") {
    static_assert(integral_constant<int, 5>::value == 5 && is_same_v<bool_constant<true>, true_type> && !false_type::value && integral_constant<int, 5>()() == 5);
    return whole(1);
}
CHECK("is_void, is_null_pointer, is_integral, is_floating_point, is_array, is_enum, is_union, is_class, is_function, is_pointer") {
    static_assert(TRAIT(is_void, const void) && TRAIT(is_null_pointer, nullptr_t) && TRAIT(is_integral, char) && NOT(is_integral, float) && TRAIT(is_floating_point, double) && TRAIT(is_array, int[2]) && TRAIT(is_enum, Old) &&
                  TRAIT(is_union, Either) && TRAIT(is_class, Plain) && NOT(is_class, Either) && TRAIT(is_function, int(int)) && TRAIT(is_pointer, int *));
    return whole(1);
}
CHECK("is_lvalue_reference, is_rvalue_reference, is_reference, is_member_object_pointer, is_member_function_pointer, is_member_pointer, is_scoped_enum") {
    static_assert(TRAIT(is_lvalue_reference, int &) && TRAIT(is_rvalue_reference, int &&) && TRAIT(is_reference, int &&) && NOT(is_reference, int) && TRAIT(is_member_object_pointer, int Plain::*) &&
                  TRAIT(is_member_function_pointer, void (Shape::*)()) && TRAIT(is_member_pointer, int Plain::*) && TRAIT(is_scoped_enum, New) && NOT(is_scoped_enum, Old));
    return whole(1);
}
CHECK("is_arithmetic, is_fundamental, is_scalar, is_object, is_compound, is_signed, is_unsigned, is_const, is_volatile, is_bounded_array, is_unbounded_array") {
    static_assert(TRAIT(is_arithmetic, float) && TRAIT(is_fundamental, void) && TRAIT(is_scalar, int *) && NOT(is_scalar, Plain) && TRAIT(is_object, Plain) && TRAIT(is_compound, Plain) && TRAIT(is_signed, int) &&
                  TRAIT(is_unsigned, unsigned) && TRAIT(is_const, const int) && TRAIT(is_volatile, volatile int) && TRAIT(is_bounded_array, int[2]) && TRAIT(is_unbounded_array, int[]));
    return whole(1);
}
CHECK("is_empty, is_polymorphic, is_abstract, is_final, is_aggregate, is_standard_layout, is_trivially_copyable, is_trivial, is_pod, has_virtual_destructor, has_unique_object_representations, is_implicit_lifetime") {
    static_assert(TRAIT(is_empty, Empty) && TRAIT(is_polymorphic, Shape) && TRAIT(is_abstract, Shape) && TRAIT(is_final, Last) && TRAIT(is_aggregate, Plain) && TRAIT(is_standard_layout, Plain) && TRAIT(is_trivially_copyable, Plain) &&
                  TRAIT(is_trivial, Plain) && TRAIT(is_pod, Plain) && TRAIT(has_virtual_destructor, Shape) && TRAIT(has_unique_object_representations, int) && NOT(has_unique_object_representations, float) && TRAIT(is_implicit_lifetime, Plain));
    return whole(1);
}
CHECK("is_constructible, is_default_constructible, is_copy_constructible, is_move_constructible, is_assignable, is_copy_assignable, is_move_assignable, is_destructible, is_swappable, is_swappable_with") {
    static_assert(TRAIT(is_constructible, string, int, char) && TRAIT(is_default_constructible, string) && NOT(is_default_constructible, Fixed) && TRAIT(is_copy_constructible, string) && TRAIT(is_move_constructible, string) &&
                  TRAIT(is_assignable, string &, char) && NOT(is_copy_assignable, Fixed) && TRAIT(is_copy_assignable, int) && TRAIT(is_move_assignable, string) && TRAIT(is_destructible, int) && TRAIT(is_swappable, int) &&
                  TRAIT(is_swappable_with, int &, int &));
    return whole(1);
}
CHECK("is_trivially_constructible, is_trivially_default_constructible, is_trivially_copy_constructible, is_trivially_move_constructible, is_trivially_assignable, is_trivially_copy_assignable, is_trivially_move_assignable, is_trivially_destructible") {
    static_assert(TRAIT(is_trivially_constructible, int, long) && TRAIT(is_trivially_default_constructible, Plain) && TRAIT(is_trivially_copy_constructible, Plain) && NOT(is_trivially_copy_constructible, string) &&
                  TRAIT(is_trivially_move_constructible, Plain) && TRAIT(is_trivially_assignable, int &, int) && TRAIT(is_trivially_copy_assignable, Plain) && TRAIT(is_trivially_move_assignable, Plain) && TRAIT(is_trivially_destructible, Plain) &&
                  NOT(is_trivially_destructible, string));
    return whole(1);
}
CHECK("is_nothrow_constructible, is_nothrow_default_constructible, is_nothrow_copy_constructible, is_nothrow_move_constructible, is_nothrow_assignable, is_nothrow_copy_assignable, is_nothrow_move_assignable, is_nothrow_destructible, is_nothrow_swappable, is_nothrow_swappable_with") {
    static_assert(TRAIT(is_nothrow_constructible, int, long) && TRAIT(is_nothrow_default_constructible, string) && NOT(is_nothrow_copy_constructible, string) && TRAIT(is_nothrow_copy_constructible, int) &&
                  TRAIT(is_nothrow_move_constructible, string) && TRAIT(is_nothrow_assignable, int &, int) && TRAIT(is_nothrow_copy_assignable, int) && TRAIT(is_nothrow_move_assignable, int) && NOT(is_nothrow_destructible, Fixed) &&
                  TRAIT(is_nothrow_destructible, string) && TRAIT(is_nothrow_swappable, int) && TRAIT(is_nothrow_swappable_with, int &, int &));
    return whole(1);
}
CHECK("is_same, is_base_of, is_convertible, is_nothrow_convertible, is_invocable, is_invocable_r, is_nothrow_invocable, is_nothrow_invocable_r, invoke_result, reference_constructs_from_temporary, reference_converts_from_temporary") {
    using Test = int (*)(char);
    using Safe = int (*)(char) noexcept;
    static_assert(TRAIT(is_same, int, signed) && TRAIT(is_base_of, Empty, Last) && TRAIT(is_convertible, int, double) && TRAIT(is_nothrow_convertible, int, double) && TRAIT(is_invocable, Test, char) && NOT(is_invocable, Test) &&
                  TRAIT(is_invocable_r, long, Test, char) && NOT(is_nothrow_invocable, Test, char) && TRAIT(is_nothrow_invocable, Safe, char) && TRAIT(is_nothrow_invocable_r, long, Safe, char) && TYPE(invoke_result, int, Test, char) &&
                  TRAIT(reference_constructs_from_temporary, const int &, long) && NOT(reference_converts_from_temporary, int &, int &));
    return whole(1);
}
CHECK("alignment_of, rank, extent, remove_extent, remove_all_extents") {
    static_assert(alignment_of<int>::value == 4 && alignment_of_v<double> == 8 && rank<int[2][3]>::value == 2 && rank_v<int> == 0 && extent<int[2][3], 1>::value == 3 && extent_v<int[2]> == 2 && TYPE(remove_extent, int[3], int[2][3]) &&
                  TYPE(remove_all_extents, int, int[2][3]));
    return whole(1);
}
CHECK("add_const, add_volatile, add_cv, remove_const, remove_volatile, remove_cv, add_lvalue_reference, add_rvalue_reference, remove_reference, remove_cvref, add_pointer, remove_pointer, make_signed, make_unsigned") {
    static_assert(TYPE(add_const, const int, int) && TYPE(add_volatile, volatile int, int) && TYPE(add_cv, const volatile int, int) && TYPE(remove_const, int, const int) && TYPE(remove_volatile, int, volatile int) &&
                  TYPE(remove_cv, int, const volatile int) && TYPE(add_lvalue_reference, int &, int) && TYPE(add_rvalue_reference, int &&, int) && TYPE(remove_reference, int, int &&) && TYPE(remove_cvref, int, const int &) &&
                  TYPE(add_pointer, int *, int) && TYPE(remove_pointer, int, int *) && TYPE(make_signed, int, unsigned) && TYPE(make_unsigned, unsigned char, char));
    return whole(1);
}
CHECK("decay, conditional, enable_if, common_type, common_reference, basic_common_reference, underlying_type, type_identity, unwrap_reference, unwrap_ref_decay, void_t, aligned_storage, aligned_union") {
    static_assert(TYPE(decay, int *, int[3]) && TYPE(conditional, char, false, int, char) && TYPE(enable_if, int, true, int) && TYPE(common_type, double, int, double) && TYPE(common_reference, const int &, int &, const int &) &&
                  TYPE(underlying_type, short, New) && TYPE(type_identity, int, int) && TYPE(unwrap_reference, int &, reference_wrapper<int>) && TYPE(unwrap_ref_decay, int &, reference_wrapper<int> &) && is_void_v<void_t<int, char>> &&
                  sizeof(basic_common_reference<int, int, type_identity_t, type_identity_t>) && sizeof(aligned_storage<16, 8>::type) == 16 && sizeof(aligned_storage_t<16, 8>) == 16 && alignof(aligned_union<4, double>::type) == 8 &&
                  sizeof(aligned_union_t<4, double>) == 8);
    return whole(1);
}
CHECK("conjunction, disjunction, negation") {
    static_assert(TRAIT(conjunction, true_type, true_type) && NOT(conjunction, true_type, false_type) && TRAIT(disjunction, false_type, true_type) && TRAIT(negation, false_type));
    return whole(1);
}
static constexpr int when() { return is_constant_evaluated() ? 1 : 2; }
CHECK("is_constant_evaluated") {
    constexpr int early = when();
    int later = when();
    return early == 1 && later == whole(2);
}
CHECK("is_virtual_base_of, is_within_lifetime") {
    // standard: c++26
    constexpr bool alive = [] { Either either = {.a = 1}; return is_within_lifetime(&either.a) && !is_within_lifetime(&either.b); }();
    static_assert(TRAIT(is_virtual_base_of, Empty, Virtual) && NOT(is_virtual_base_of, Empty, Last) && alive);
    return whole(1);
}
