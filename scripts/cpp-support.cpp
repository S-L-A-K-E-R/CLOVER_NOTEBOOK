// Linked into every C++ program. The C++ library ends a program without a word
// when nothing catches an exception. This says which one it was, like the
// libraries of GCC and Clang on a desktop.
#include <cerrno>
#include <cstdio>
#include <cstdlib>
#include <cxxabi.h>
#include <ctime>
#include <exception>
#include <filesystem>
#include <system_error>
#include <typeinfo>
#include <wasi/libc.h>

extern "C" int __real___main_void();
extern "C" int __wrap___main_void() {
  try {
    return __real___main_void();
  } catch (...) {
    std::terminate();
  }
}

// Waits for a change by another thread, but there is only this one. The C library
// would stop the program at this instruction. A wait with a limit, such as
// std::condition_variable::wait_for, now takes its time instead.
int __wasilibc_futex_wait(volatile int *address, int value, clockid_t clock,
                          const timespec *time, unsigned flags) {
  if (*address != value) return -EWOULDBLOCK;
  if (!time) {
    std::fflush(nullptr);
    std::fputs("The program waits for another thread forever. "
               "Programs on the web have only one.\n",
               stderr);
    std::abort();
  }
  const bool absolute = flags & __WASILIBC_FUTEX_TIMESPEC_ABSOLUTE;
  clock_nanosleep(clock, absolute ? TIMER_ABSTIME : 0, time, nullptr);
  return -ETIMEDOUT;
}

int __wasilibc_futex_wake(volatile int *, int, unsigned) { return 0; }

// The C library has no realpath, so std::filesystem::canonical and all that is
// built on it only report an error. There are no links here, which leaves
// little to resolve.
namespace fs = std::filesystem;
#define canonical _ZNSt3__210filesystem11__canonicalERKNS0_4pathEPNS_10error_codeE
#define wrapped(name) wrapped_(name)
#define wrapped_(name) __wrap_##name
extern "C" fs::path wrapped(canonical)(const fs::path &path,
                                       std::error_code *error) {
  if (error) error->clear();
  std::error_code problem;
  fs::path absolute = fs::absolute(path, problem);
  if (!problem) fs::status(path, problem);
  if (!problem) {
    absolute = absolute.lexically_normal();
    return absolute.has_filename() ? absolute : absolute.parent_path();
  }
  if (!error)
    throw fs::filesystem_error("in canonical", path, problem);
  *error = problem;
  return {};
}

static void explain() {
  const std::type_info *type = abi::__cxa_current_exception_type();
  if (!type) {
    std::fputs("terminate called without an active exception\n", stderr);
    std::abort();
  }
  int status = 0;
  const char *name =
      abi::__cxa_demangle(type->name(), nullptr, nullptr, &status);
  std::fflush(nullptr);
  std::fprintf(stderr,
               "terminate called after throwing an instance of '%s'\n",
               name ? name : type->name());
  try {
    throw;
  } catch (const std::exception &exception) {
    std::fprintf(stderr, "  what():  %s\n", exception.what());
  } catch (...) {
  }
  std::abort();
}

// Early, so that it is there for the constructors of the program's variables.
__attribute__((constructor(101))) static void install() {
  std::set_terminate(explain);
  // A prompt without a newline must show before the program waits for input.
  std::setvbuf(stdout, nullptr, _IONBF, 0);
  std::setvbuf(stderr, nullptr, _IONBF, 0);
}
