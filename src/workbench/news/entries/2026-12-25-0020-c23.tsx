import { Banner } from "../Banner";
import type { Update } from "../updates";

// 23 in binary, as printf("%b") writes it.
const bits = [1, 0, 1, 1, 1];

const update: Update = {
  title: "C23 is here",
  text: "Write C in its latest standard, with nullptr, constexpr, typeof and binary numbers. What it added to the standard library is there too, checked piece by piece.",
  details: [
    <>
      Choose <b>C23</b> at the top, or <b>GNU23</b> in <b>Settings</b>,{" "}
      <b>Compiler</b>. The first program downloads a newer C library, about 0.6
      MB.
    </>,
    <>
      That library also has <code>setjmp</code>, <code>signal</code>,{" "}
      <code>clock</code> and <code>printf</code> for <code>long double</code>,
      which C17 and older do not have here.
    </>,
    <>
      New headers and functions, such as <code>{"<stdbit.h>"}</code> and{" "}
      <code>strfromd</code>, are explained with examples under{" "}
      <b>What C23 added</b> in the Libraries panel.
    </>,
  ],
  Banner: () => (
    <Banner tone="keyword">
      {bits.map((bit, i) => (
        <g key={i} transform={`translate(${72 + i * 40} 14)`}>
          <rect className="surface" width="32" height="50" rx="7" />
          {bit ? (
            <path className="stroke" d="M11 18L17 13V37M11 37H23" />
          ) : (
            <rect
              className="lines"
              x="10"
              y="13"
              width="12"
              height="24"
              rx="6"
            />
          )}
        </g>
      ))}
    </Banner>
  ),
};
export default update;
