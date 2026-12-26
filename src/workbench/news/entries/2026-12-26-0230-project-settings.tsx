import { Banner } from "../Banner";
import type { Update } from "../updates";

// Header folders that lead to one program.
const folders = [12, 32, 52];

const update: Update = {
  title: "Bring your project as it is",
  text: "Header folders and defines now come from the project’s own Makefile or CMakeLists.txt, so its includes work without changes.",
  details: [
    <>
      <code>#include "list.h"</code> finds <code>lib/list/inc/list.h</code> when
      the build file has <code>-Ilib/list/inc</code>. Completion, parameters and
      renaming follow it too.
    </>,
    <>
      <b>Run</b>, <b>Project settings</b> shows what Clover Notebook found. What
      you change there is kept in <code>clover-project.json</code>.
    </>,
    <>
      If a header is in a folder that the compiler does not know,{" "}
      <b>Problems</b> offers to add it with one click.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      {folders.map((y) => (
        <g key={y}>
          <path
            className="surface"
            d={`M60 ${y + 3}q0 -3 3 -3h8l3 3h15q3 0 3 3v8q0 3 -3 3h-26q-3 0 -3 -3Z`}
          />
          <path
            className="stroke"
            d={`M100 ${y + 9}C140 ${y + 9} 150 40 192 40`}
          />
        </g>
      ))}
      <rect className="surface" x="196" y="16" width="48" height="48" rx="7" />
      <path className="stroke" d="M208 30H232M208 40H226M208 50H230" />
    </Banner>
  ),
};
export default update;
