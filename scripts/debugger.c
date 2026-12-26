// Linked into programs that run in the debugger. src/runtime/debugger/stops.ts
// calls clover_debug_line before each line of the user's source. It keeps the
// list of functions that are running and asks the page only where it could stop,
// because calling JavaScript for every line would be slow.
//
// Built without a red zone: this runs between any two instructions of a
// function, whose variables can be right below the stack pointer.

#define IMPORT(name) \
  __attribute__((import_module("clover"), import_name(#name))) name

// Whether to stop here. Only this one can leave the program and come back.
int IMPORT(debug_check)(unsigned point, int same);
void IMPORT(debug_wait)(void);
// Now and then, so that the page can say that something changed.
void IMPORT(debug_breathe)(void);

struct frame {
  // Where the variables of the function are.
  unsigned base;
  unsigned point;
};

// The same order as in session.ts.
struct {
  struct frame *frames;
  unsigned depth;
  unsigned most;
  // Stops at the next line of a function that is not deeper than this.
  unsigned limit;
  // For each point: whether it has a breakpoint, and the function it is in.
  unsigned char *armed;
  struct function {
    unsigned number;
    // How much of the stack its variables take.
    unsigned size;
    // The line, times two, and one more for the first point of the function.
    unsigned line;
  } *functions;
  unsigned left;
} clover_debug = {.left = 1};

__attribute__((export_name("clover_debug_state"))) void *clover_debug_state(
    void) {
  return &clover_debug;
}

__attribute__((export_name("clover_debug_line"))) void clover_debug_line(
    unsigned base, unsigned point) {
  struct frame *frames = clover_debug.frames;
  struct function *functions = clover_debug.functions;
  struct function *function = &functions[point];
  // The stack grows down, so the caller's variables come after these. What is
  // before has returned.
  unsigned caller = base + function->size;
  unsigned depth = clover_debug.depth;
  unsigned same = depth;
  while (same && frames[same - 1].base <= caller &&
         (frames[same - 1].base != base ||
          functions[frames[same - 1].point].number != function->number))
    same--;
  // Still on the line of the point before. One line often has several, because
  // Clang writes some of its code more than once.
  int again = 0;
  if (same && frames[same - 1].base == base) {
    depth = same;
    again = !(function->line & 1) &&
            functions[frames[same - 1].point].line >> 1 == function->line >> 1;
  } else {
    while (depth && frames[depth - 1].base < caller) depth--;
    if (depth < clover_debug.most) depth++;
    frames[depth - 1].base = base;
  }
  frames[depth - 1].point = point;
  clover_debug.depth = depth;
  if (!--clover_debug.left) {
    clover_debug.left = 1 << 16;
    debug_breathe();
  }
  if (((clover_debug.armed[point] && !again) || depth <= clover_debug.limit) &&
      debug_check(point, again))
    debug_wait();
}
