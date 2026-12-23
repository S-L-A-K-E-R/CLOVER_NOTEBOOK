import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Run finds your other C files",
  text: "Split a program over several C files and press Run. Clover links the ones it needs.",
  details: [
    <>
      Run the file that contains <code>main</code>. The terminal names every
      file that was linked.
    </>,
    <>
      If two files define the same function, Clover asks you instead of
      guessing.
    </>,
    <>
      <b>Choose C files</b> below the output lets you decide yourself.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      <Lines
        count={14}
        line={(t) => `M0 ${t * 80}C110 ${t * 80} 130 40 190 40S290 40 320 40`}
      />
      {[8, 32, 56].map((y) => (
        <rect
          key={y}
          className="surface"
          x="62"
          y={y}
          width="34"
          height="16"
          rx="4"
        />
      ))}
      <path
        className="stroke soft"
        d="M96 16C140 16 150 40 190 40M96 40H190M96 64C140 64 150 40 190 40"
        strokeWidth="2.5"
      />
      <circle className="solid" cx="206" cy="40" r="17" />
      <path className="surface" d="M201 31L215 40L201 49Z" />
    </Banner>
  ),
};
export default update;
