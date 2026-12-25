// Threads take turns, and one that reads an atomic variable again and again may
// wait for another one. After many reads, that one gets its turn.
#pragma once
#include <__config>

extern "C" int __clover_spins;
extern "C" void __clover_spin() _NOEXCEPT;

_LIBCPP_HIDE_FROM_ABI inline _LIBCPP_ALWAYS_INLINE void __clover_spinning() _NOEXCEPT {
  if (++__clover_spins > 1000)
    __clover_spin();
}
