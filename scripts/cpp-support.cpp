// Linked into every C++ program. The C++ library ends a program without a word
// when nothing catches an exception. This says which one it was, like the
// libraries of GCC and Clang on a desktop.
#include <cstdio>
#include <cstdlib>
#include <cxxabi.h>
#include <exception>
#include <filesystem>
#include <system_error>
#include <typeinfo>
#include <unwind.h>

extern "C" int __real___main_void();
extern "C" int __wrap___main_void() {
  try {
    return __real___main_void();
  } catch (...) {
    std::terminate();
  }
}

// The same for the other threads, see scripts/threads.cpp.
extern "C" void *__clover_call(void *(*function)(void *), void *argument) {
  try {
    return function(argument);
  } catch (...) {
    std::terminate();
  }
}

// What the C++ library has in Unwind-wasm.c, for one thread: how an exception
// finds the function that catches it. The compiler writes into this variable
// and reads the answer from it, and expects one for each thread.
struct LandingPad {
  uintptr_t index, table, selector;
};
__asm__(".globl __cpp_exception\n"
        ".tagtype __cpp_exception i32\n"
        "__cpp_exception:\n");
extern "C" {
thread_local LandingPad __wasm_lpad_context;
_Unwind_Reason_Code __gxx_personality_wasm0(int, _Unwind_Action,
                                            _Unwind_Exception_Class,
                                            _Unwind_Exception *,
                                            _Unwind_Context *);
_Unwind_Reason_Code _Unwind_CallPersonality(void *pointer) {
  auto *exception = static_cast<_Unwind_Exception *>(pointer);
  __wasm_lpad_context.selector = 0;
  return __gxx_personality_wasm0(
      1, _UA_SEARCH_PHASE, exception->exception_class, exception,
      reinterpret_cast<_Unwind_Context *>(&__wasm_lpad_context));
}
_Unwind_Reason_Code _Unwind_RaiseException(_Unwind_Exception *exception) {
  __builtin_wasm_throw(0, exception);
}
void _Unwind_DeleteException(_Unwind_Exception *exception) {
  if (exception->exception_cleanup)
    exception->exception_cleanup(_URC_FOREIGN_EXCEPTION_CAUGHT, exception);
}
static LandingPad *pad(_Unwind_Context *context) {
  return reinterpret_cast<LandingPad *>(context);
}
void _Unwind_SetGR(_Unwind_Context *context, int index, _Unwind_Word value) {
  if (index == 1) pad(context)->selector = value;
}
_Unwind_Word _Unwind_GetIP(_Unwind_Context *context) {
  return pad(context)->index + 2;
}
void _Unwind_SetIP(_Unwind_Context *, _Unwind_Word) {}
void *_Unwind_GetLanguageSpecificData(_Unwind_Context *context) {
  return reinterpret_cast<void *>(pad(context)->table);
}
uintptr_t _Unwind_GetRegionStart(_Unwind_Context *) { return 0; }
}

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
