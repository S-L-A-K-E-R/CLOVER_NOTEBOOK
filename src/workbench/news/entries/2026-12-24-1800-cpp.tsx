import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "C++, beside C",
  text: "Write and run C++, from C++98 to C++26, with its whole standard library and exceptions. The name of a file decides its language.",
  details: [
    <>
      Create a <code>.cpp</code> file, or open a project. Clover Notebook finds
      the other files that a program needs, also when it mixes C and C++.
    </>,
    <>
      Completion adds the missing <code>#include</code>, and the outline, code
      coverage, the profiler and the visualizer know classes, templates and
      exceptions.
    </>,
    <>
      Choose the standard beside <b>Run</b>. The library is about 3 MB and is
      only downloaded once a program uses C++.
    </>,
  ],
  Banner: () => (
    <Banner tone="type">
      <path className="lines" d="M0 14H96M0 66H96M224 14H320M224 66H320" />
      <path className="lines" d="M0 27H78M0 40H70M0 53H78" />
      <path className="lines" d="M242 27H320M250 40H320M242 53H320" />
      <path
        className="surface"
        d="M148 20A26 26 0 1 0 148 60L139 50A13 13 0 1 1 139 30Z"
      />
      <path
        className="surface"
        d="M166 31H172V37H178V43H172V49H166V43H160V37H166Z"
      />
      <path
        className="surface"
        d="M196 31H202V37H208V43H202V49H196V43H190V37H196Z"
      />
    </Banner>
  ),
};
export default update;
