// The headers of the C++ standard library that Clover includes, by the standard
// they came with. <generator>, <stacktrace>, <spanstream>, <stdfloat>,
// <hazard_pointer> and <rcu> are not part of the library it is built with.
const headers = {
  "C++98":
    "vector deque list map set stack queue bitset valarray string locale iostream fstream sstream iomanip istream ostream ios iosfwd streambuf strstream algorithm numeric iterator functional utility memory new complex limits exception stdexcept typeinfo cassert cctype cerrno cfloat climits clocale cmath csetjmp csignal cstdarg cstddef cstdio cstdlib cstring ctime cwchar cwctype",
  "C++11":
    "array forward_list unordered_map unordered_set regex codecvt tuple initializer_list scoped_allocator random ratio chrono system_error type_traits typeindex thread mutex atomic condition_variable future cfenv cinttypes cstdint cuchar",
  "C++14": "shared_mutex",
  "C++17":
    "string_view charconv filesystem execution optional variant any memory_resource",
  "C++20":
    "span format syncstream ranges compare numbers bit source_location concepts coroutine semaphore latch barrier stop_token version",
  "C++23": "flat_map flat_set mdspan print expected",
  "C++26": "text_encoding",
};

/** 98, 11 and so on, in an order that can be compared: C++98 is 1998. */
export function cppYear(edition: string) {
  const suffix = edition.slice(-2);
  return Number((suffix === "98" ? "19" : "20") + suffix);
}

export const cppEdition = new Map(
  Object.entries(headers).flatMap(([edition, names]) =>
    names.split(" ").map((name) => [name, edition] as const),
  ),
);
