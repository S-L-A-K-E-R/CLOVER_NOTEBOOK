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
int IMPORT(debug_check)(unsigned point);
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
  // A function without variables of its own has the lowest bit set.
  unsigned char *armed;
  unsigned *functions;
  unsigned left;
} clover_debug = {.left = 1};

__attribute__((export_name("clover_debug_state"))) void *clover_debug_state(
    void) {
  return &clover_debug;
}

__attribute__((export_name("clover_debug_line"))) void clover_debug_line(
    unsigned base, unsigned point) {
  struct frame *frames = clover_debug.frames;
  unsigned function = clover_debug.functions[point];
  unsigned depth = clover_debug.depth;
  // The stack grows down. What is below has returned.
  while (depth && frames[depth - 1].base < base) depth--;
  unsigned same = depth;
  while (same && frames[same - 1].base == base &&
         clover_debug.functions[frames[same - 1].point] != function)
    same--;
  if (same && frames[same - 1].base == base)
    depth = same;
  else {
    // Only a function without variables shares its place with its caller.
    if (!(function & 1)) depth = same;
    if (depth < clover_debug.most) depth++;
    frames[depth - 1].base = base;
  }
  frames[depth - 1].point = point;
  clover_debug.depth = depth;
  if (!--clover_debug.left) {
    clover_debug.left = 1 << 16;
    debug_breathe();
  }
  if ((clover_debug.armed[point] || depth <= clover_debug.limit) &&
      debug_check(point))
    debug_wait();
}
