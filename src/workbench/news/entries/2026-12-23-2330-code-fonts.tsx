import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Pick your code font",
  text: "Nine open source fonts for your code, from Fira Code to IBM Plex Mono. Compare them in Settings, then Editor, then Code font.",
  details: [
    <>
      The font applies everywhere you see code: files, notebooks, the terminal
      and outputs.
    </>,
    <>
      Five of them can join pairs such as <code>!=</code> into one symbol. Turn
      on <b>Font ligatures</b> just below to see it.
    </>,
    <>
      <b>Atkinson Hyperlegible Mono</b> is made for people with low vision, with
      letters that are hard to confuse.
    </>,
  ],
  Banner: () => (
    <Banner tone="fn">
      <path className="stroke soft" d="M0 20H320M0 60H320" />
      {/* The same braces, from thin to bold. */}
      {[1, 2, 3.5, 5.5, 8].map((weight, i) => (
        <path
          key={weight}
          className="stroke"
          strokeWidth={weight}
          transform={`translate(${48 + i * 50} 20)`}
          d="M10 0Q2 0 2 8V13Q2 20 -5 20Q2 20 2 27V32Q2 40 10 40M20 0Q28 0 28 8V13Q28 20 35 20Q28 20 28 27V32Q28 40 20 40"
        />
      ))}
    </Banner>
  ),
};
export default update;
