import { msg } from "./i18n/translate.ts";

// The headers of the C++ standard library, with the standard they came with and
// names to search for: all of C++23, and those of C++26 that our library has.
// Those of C, such as <cstdio>, are below.
export const cppHeaders: [
  header: string,
  edition: string,
  description: string,
  keywords: string,
][] = [
  // Containers
  ["array", "C++11", msg("Array with a fixed size"), "std::array"],
  ["vector", "C++98", msg("Array that grows"), "std::vector push_back list"],
  ["deque", "C++98", msg("Queue that grows at both ends"), "std::deque"],
  ["list", "C++98", msg("Linked list in both directions"), "std::list"],
  [
    "forward_list",
    "C++11",
    msg("Linked list in one direction"),
    "std::forward_list",
  ],
  ["map", "C++98", msg("Sorted keys with values"), "std::map multimap dict"],
  ["set", "C++98", msg("Sorted unique values"), "std::set multiset"],
  [
    "unordered_map",
    "C++11",
    msg("Hash table of keys with values"),
    "std::unordered_map hash dictionary",
  ],
  [
    "unordered_set",
    "C++11",
    msg("Hash table of unique values"),
    "std::unordered_set hash",
  ],
  [
    "flat_map",
    "C++23",
    msg("Sorted keys and values in arrays"),
    "std::flat_map flat_multimap",
  ],
  [
    "flat_set",
    "C++23",
    msg("Sorted unique values in an array"),
    "std::flat_set flat_multiset",
  ],
  ["stack", "C++98", msg("Last in, first out"), "std::stack push pop top"],
  ["queue", "C++98", msg("Queue and priority queue"), "priority_queue heap"],
  ["span", "C++20", msg("View of values side by side"), "std::span"],
  [
    "mdspan",
    "C++23",
    msg("View of values with several dimensions"),
    "std::mdspan matrix",
  ],
  ["bitset", "C++98", msg("Fixed number of bits"), "std::bitset"],
  ["valarray", "C++98", msg("Arithmetic on whole arrays"), "std::valarray"],
  // Text
  ["string", "C++98", msg("Text"), "std::string to_string stoi getline"],
  ["string_view", "C++17", msg("View of text"), "std::string_view"],
  ["format", "C++20", msg("Values as formatted text"), "std::format"],
  ["print", "C++23", msg("Formatted output"), "std::print std::println"],
  ["regex", "C++11", msg("Regular expressions"), "std::regex match replace"],
  [
    "charconv",
    "C++17",
    msg("Fast conversion between numbers and text"),
    "from_chars to_chars",
  ],
  ["locale", "C++98", msg("Conventions of languages"), "std::locale facet"],
  ["codecvt", "C++11", msg("Conversion of Unicode text"), "codecvt_utf8"],
  [
    "text_encoding",
    "C++26",
    msg("Names of text encodings"),
    "std::text_encoding",
  ],
  // Input and output
  ["iostream", "C++98", msg("Terminal input and output"), "cout cin cerr endl"],
  ["fstream", "C++98", msg("Reading and writing files"), "ifstream ofstream"],
  [
    "sstream",
    "C++98",
    msg("Text used like a file"),
    "stringstream istringstream ostringstream",
  ],
  [
    "iomanip",
    "C++98",
    msg("Width, precision and fill of output"),
    "setw setprecision setfill put_time",
  ],
  ["istream", "C++98", msg("Input streams"), "std::istream getline"],
  ["ostream", "C++98", msg("Output streams"), "std::ostream endl flush"],
  ["ios", "C++98", msg("Base of all streams"), "hex fixed boolalpha"],
  ["iosfwd", "C++98", msg("Declarations of streams"), "ostream istream"],
  ["streambuf", "C++98", msg("Buffers of streams"), "std::streambuf"],
  [
    "syncstream",
    "C++20",
    msg("Output that is not mixed up"),
    "std::osyncstream",
  ],
  [
    "spanstream",
    "C++23",
    msg("Streams in memory that you provide"),
    "std::spanstream",
  ],
  ["strstream", "C++98", msg("Older streams in memory"), "ostrstream"],
  [
    "filesystem",
    "C++17",
    msg("Files, folders and paths"),
    "std::filesystem path exists directory_iterator",
  ],
  // Algorithms and functions
  [
    "algorithm",
    "C++98",
    msg("Sorting, searching and changing sequences"),
    "sort find count max min transform reverse",
  ],
  [
    "numeric",
    "C++98",
    msg("Sums and other numeric algorithms"),
    "accumulate iota reduce gcd lcm",
  ],
  ["ranges", "C++20", msg("Algorithms and views for ranges"), "std::views"],
  ["iterator", "C++98", msg("Positions in containers"), "begin end distance"],
  [
    "execution",
    "C++17",
    msg("Policies for parallel algorithms"),
    "std::execution::par",
  ],
  [
    "functional",
    "C++98",
    msg("Functions as values"),
    "std::function bind hash plus less",
  ],
  // Values
  ["optional", "C++17", msg("Value that can be missing"), "std::optional"],
  ["variant", "C++17", msg("One of several types"), "std::variant visit"],
  ["any", "C++17", msg("Value of any type"), "std::any any_cast"],
  ["expected", "C++23", msg("Result or error"), "std::expected unexpected"],
  ["tuple", "C++11", msg("Fixed group of values"), "std::tuple tie get"],
  ["utility", "C++98", msg("Pairs, move and swap"), "std::pair move forward"],
  [
    "initializer_list",
    "C++11",
    msg("Values between braces"),
    "std::initializer_list",
  ],
  ["compare", "C++20", msg("Three-way comparison"), "strong_ordering <=>"],
  // Memory
  [
    "memory",
    "C++98",
    msg("Smart pointers and allocators"),
    "unique_ptr shared_ptr make_unique make_shared",
  ],
  [
    "memory_resource",
    "C++17",
    msg("Allocators that share a memory pool"),
    "std::pmr monotonic_buffer_resource",
  ],
  [
    "scoped_allocator",
    "C++11",
    msg("Allocators for nested containers"),
    "scoped_allocator_adaptor",
  ],
  ["new", "C++98", msg("Requests for memory"), "bad_alloc nothrow launder"],
  // Numbers
  [
    "random",
    "C++11",
    msg("Random numbers"),
    "mt19937 uniform_int_distribution",
  ],
  ["numbers", "C++20", msg("Mathematical constants"), "std::numbers::pi e"],
  [
    "complex",
    "C++98",
    msg("Complex numbers and functions"),
    "std::complex polar arg",
  ],
  ["ratio", "C++11", msg("Fractions at compile time"), "std::ratio milli"],
  [
    "limits",
    "C++98",
    msg("Limits of number types"),
    "std::numeric_limits max min infinity",
  ],
  ["bit", "C++20", msg("Single bits of numbers"), "popcount bit_cast endian"],
  [
    "stdfloat",
    "C++23",
    msg("Floating-point types with a fixed size"),
    "float16_t float128_t",
  ],
  [
    "chrono",
    "C++11",
    msg("Clocks, durations and dates"),
    "std::chrono steady_clock milliseconds time",
  ],
  // Errors
  ["exception", "C++98", msg("Base of exceptions"), "std::exception terminate"],
  [
    "stdexcept",
    "C++98",
    msg("Common exceptions"),
    "runtime_error logic_error out_of_range invalid_argument",
  ],
  [
    "system_error",
    "C++11",
    msg("Errors of the system"),
    "std::error_code system_error errc",
  ],
  [
    "source_location",
    "C++20",
    msg("File, line and function of a call"),
    "std::source_location",
  ],
  ["stacktrace", "C++23", msg("Calls that led here"), "std::stacktrace"],
  // Types
  [
    "type_traits",
    "C++11",
    msg("Questions about types at compile time"),
    "is_same enable_if decay",
  ],
  ["concepts", "C++20", msg("Requirements for types"), "integral same_as"],
  ["typeinfo", "C++98", msg("Type of a value at run time"), "typeid bad_cast"],
  ["typeindex", "C++11", msg("Types as keys"), "std::type_index"],
  // Coroutines and threads
  [
    "coroutine",
    "C++20",
    msg("Functions that pause and continue"),
    "co_await co_yield coroutine_handle",
  ],
  ["generator", "C++23", msg("Coroutine that yields values"), "std::generator"],
  ["thread", "C++11", msg("Threads"), "std::thread jthread sleep_for"],
  ["mutex", "C++11", msg("Locks"), "std::mutex lock_guard unique_lock"],
  ["shared_mutex", "C++14", msg("Locks with many readers"), "shared_lock"],
  ["atomic", "C++11", msg("Atomic types and operations"), "std::atomic"],
  [
    "condition_variable",
    "C++11",
    msg("Waiting for another thread"),
    "std::condition_variable",
  ],
  ["future", "C++11", msg("Results that come later"), "async promise future"],
  ["semaphore", "C++20", msg("Semaphores"), "counting_semaphore"],
  ["latch", "C++20", msg("Waiting for a number of threads once"), "std::latch"],
  [
    "barrier",
    "C++20",
    msg("Waiting for a group of threads again and again"),
    "std::barrier",
  ],
  ["stop_token", "C++20", msg("Requests to stop"), "std::stop_source"],
  ["version", "C++20", msg("Supported features of the library"), "__cpp_lib"],
];

// The C library as C++ includes it: <cstdio> is <stdio.h> with names in std.
export const cppFromC: [stem: string, edition: string][] = [
  ["assert", "C++98"],
  ["ctype", "C++98"],
  ["errno", "C++98"],
  ["fenv", "C++11"],
  ["float", "C++98"],
  ["inttypes", "C++11"],
  ["limits", "C++98"],
  ["locale", "C++98"],
  ["math", "C++98"],
  ["setjmp", "C++98"],
  ["signal", "C++98"],
  ["stdarg", "C++98"],
  ["stddef", "C++98"],
  ["stdint", "C++11"],
  ["stdio", "C++98"],
  ["stdlib", "C++98"],
  ["string", "C++98"],
  ["time", "C++98"],
  ["uchar", "C++11"],
  ["wchar", "C++98"],
  ["wctype", "C++98"],
];

/** <stdio.h> for <cstdio>. */
export function cHeader(header: string) {
  const stem = header.slice(1);
  return header[0] === "c" && cppFromC.some(([name]) => name === stem)
    ? stem + ".h"
    : undefined;
}

// Not part of the library that Clover builds C++ with.
export const absentCppHeaders = [
  "generator",
  "spanstream",
  "stacktrace",
  "stdfloat",
];

/** 98, 11 and so on, in an order that can be compared: C++98 is 1998. */
export function cppYear(edition: string) {
  const suffix = edition.slice(-2);
  return Number((suffix === "98" ? "19" : "20") + suffix);
}

/** The headers that programs can include. */
export const cppEdition = new Map([
  ...cppHeaders
    .filter(([header]) => !absentCppHeaders.includes(header))
    .map(([header, edition]) => [header, edition] as const),
  ...cppFromC.map(([stem, edition]) => ["c" + stem, edition] as const),
]);
