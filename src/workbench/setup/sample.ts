import type { Language } from "../../language.ts";
import { strictnessLevels, type Strictness } from "../../strictness.ts";

/** What Clang says about a line, and the first level at which it does. */
export type Finding = { line: number; from: Strictness; message: string };
export type Sample = { code: string; findings: Finding[] };

// One mistake for each level, in the order of the levels.
// tests/strictness.test.ts compiles both programs and compares every message.
export const samples: Record<Language, Sample> = {
  c: {
    code: `#include <stdio.h>

int main(void) {
    int lives = 3, bonus;
    unsigned level = 5;
    double score = 99.5;
    int points = score;

    if (level > lives) printf("Too hard?\\n");
    printf("%s points\\n", points);
    return 0;
}`,
    findings: [
      {
        line: 10,
        from: "relaxed",
        message:
          "format specifies type 'char *' but the argument has type 'int'",
      },
      { line: 4, from: "balanced", message: "unused variable 'bonus'" },
      {
        line: 9,
        from: "strict",
        message:
          "comparison of integers of different signs: 'unsigned int' and 'int'",
      },
      {
        line: 7,
        from: "expert",
        message:
          "implicit conversion turns floating-point number into integer: 'double' to 'int'",
      },
    ],
  },
  "c++": {
    code: `#include <iostream>

int main() {
    int lives = 3, bonus;
    unsigned level = 5;
    double score = 99.5;
    int points = score;

    if (level > lives) std::cout << "Too hard?\\n";
    std::cout << "Points: " + points;
}`,
    findings: [
      {
        line: 10,
        from: "relaxed",
        message: "adding 'int' to a string does not append to the string",
      },
      { line: 4, from: "balanced", message: "unused variable 'bonus'" },
      {
        line: 9,
        from: "strict",
        message:
          "comparison of integers of different signs: 'unsigned int' and 'int'",
      },
      {
        line: 7,
        from: "expert",
        message:
          "implicit conversion turns floating-point number into integer: 'double' to 'int'",
      },
    ],
  },
};

/** What the compiler reports at this level, which includes the ones below. */
export const findingsAt = ({ findings }: Sample, strictness: Strictness) =>
  findings.filter(
    ({ from }) =>
      strictnessLevels.indexOf(from) <= strictnessLevels.indexOf(strictness),
  );
