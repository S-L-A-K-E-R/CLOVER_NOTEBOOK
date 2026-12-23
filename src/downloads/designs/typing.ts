import { green, plain } from "../../loading/grid.ts";
import { code } from "../brush.ts";
import type { Design } from "../designs.ts";

// Short enough for the narrowest side bar. At most eight lines of 30.
const programs = [
  `#include <stdio.h>

int main(void) {
  int leaves = 4;
  while (leaves--)
    puts("lucky");
  return 0;
}`,
  `typedef struct clover {
  int leaves;
  struct clover *next;
} clover;

int lucky(clover *c) {
  return c->leaves == 4;
}`,
  `void grow(field *f) {
  while (f->sunny) {
    clover *c = next(f);
    c->height += rain();
    if (c->height > 9)
      bloom(c);
  }
}`,
];
const colored =
  /#include|<stdio\.h>|"\w+"|\b(?:int|void|while|for|if|return|typedef|struct)\b/g;

// A C program is typed. It is complete when the download is.
export const typing: Design = {
  rows: 8,
  create(grid, random) {
    const text = programs[Math.floor(random() * programs.length)];
    const accent = new Set<number>();
    for (const { index, 0: word } of text.matchAll(colored))
      for (let i = 0; i < word.length; i++) accent.add(index + i);
    return (time, progress) => {
      const typed = Math.floor(progress * text.length);
      // Fresh characters glow for a moment, and light runs over the others.
      const sweep = (time * 40) % 90;
      let row = 0;
      let column = 1;
      for (let i = 0; i <= text.length; i++) {
        if (i === typed && time % 1 < 0.6) grid.put(column, row, 1, code("#"));
        if (i === text.length) break;
        if (text[i] === "\n") {
          row++;
          column = 1;
          continue;
        }
        if (text[i] !== " " && i !== typed) {
          const near = Math.max(0, 1 - Math.abs(column + row * 2 - sweep) / 5);
          const fresh = Math.max(0, 1 - (typed - i) / 8);
          grid.put(
            column,
            row,
            i > typed ? 0.12 : Math.min(1, 0.62 + 0.38 * Math.max(near, fresh)),
            code(i > typed ? "." : text[i]),
            accent.has(i) ? green : plain,
          );
        }
        column++;
      }
    };
  },
};
