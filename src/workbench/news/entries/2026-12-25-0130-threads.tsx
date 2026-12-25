import { Banner } from "../Banner";
import type { Update } from "../updates";

// Where each thread works, one after the other.
const turns = [
  [0, 0, 46],
  [1, 50, 34],
  [2, 88, 26],
  [0, 118, 30],
  [2, 152, 40],
  [1, 196, 44],
];

const update: Update = {
  title: "Threads in C++ and C23",
  text: "Programs can start threads, with locks, condition variables, semaphores and std::async. In C they come from <threads.h>.",
  details: [
    <>
      Threads take turns, because a web page gives a program one core. They wait
      for each other as on a desktop, but do not make a calculation faster.
    </>,
    <>
      A deadlock ends the program and says so. The profiler and the visualizer
      keep the calls of each thread apart.
    </>,
    <>
      Also new in C++23: <code>{"<generator>"}</code>,{" "}
      <code>{"<stacktrace>"}</code>, <code>{"<spanstream>"}</code>,{" "}
      <code>std::move_only_function</code> and <code>views::chunk</code>.
    </>,
  ],
  Banner: () => (
    <Banner tone="number">
      {[0, 1, 2].map((row) => (
        <path key={row} className="lines" d={`M40 ${18 + row * 23}H280`} />
      ))}
      {turns.map(([row, x, width]) => (
        <rect
          key={x}
          className="surface"
          x={40 + x}
          y={10 + row * 23}
          width={width}
          height="16"
          rx="5"
        />
      ))}
    </Banner>
  ),
};
export default update;
