import { Banner } from "../Banner";
import type { Update } from "../updates";

const leaf =
  "M0 -2C-13 -9 -20 -19 -14 -27C-9 -33 -2 -31 0 -25C2 -31 9 -33 14 -27C20 -19 13 -9 0 -2Z";

const update: Update = {
  title: "Choose how strict C should be",
  text: "Your first new program now asks which C or C++ you write and how many warnings you want, with an example that shows the difference.",
  details: [
    <>
      <b>Relaxed</b> is as calm as a default build in VS Code. <b>Expert</b>{" "}
      reports every conversion that can lose a value.
    </>,
    <>
      New visitors start with <b>Relaxed</b>. If you used Clover Notebook
      before, your setting stays as it was.
    </>,
    <>
      Change it any time under <b>Settings</b>, <b>Compiler</b>. Notebooks no
      longer warn about variables that a later cell can use.
    </>,
  ],
  Banner: () => (
    <Banner tone="accent">
      {[1, 2, 3, 4].map((leaves) => (
        <g key={leaves} transform={`translate(${leaves * 64} 42) scale(0.8)`}>
          {[45, 135, 225, 315].map((turn, i) => (
            <path
              key={turn}
              className={i < leaves ? undefined : "lines"}
              fill={i < leaves ? "currentColor" : "none"}
              d={leaf}
              transform={`rotate(${turn})`}
            />
          ))}
        </g>
      ))}
    </Banner>
  ),
};
export default update;
