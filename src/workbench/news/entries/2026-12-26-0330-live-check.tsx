import { Banner } from "../Banner";
import type { Update } from "../updates";

// A wavy underline from one place to another.
const wave = (from: number, to: number, y: number) => {
  let path = `M${from} ${y}`;
  for (let x = from; x < to; x += 8) path += "q2 -4 4 0t4 0";
  return path;
};

const update: Update = {
  title: "Mistakes show while you type",
  text: "Clang now reads your code whenever you pause and underlines what is wrong. No need to run it first.",
  details: [
    <>
      It works in C and C++, in headers and in every cell of a notebook, with
      the warnings that you chose under <b>Strictness</b>.
    </>,
    <>
      The numbers at the bottom left count errors and warnings. Click them to
      see the list.
    </>,
    <>
      Prefer silence? Turn off <b>Find mistakes while you type</b> in{" "}
      <b>Settings</b>.
    </>,
  ],
  Banner: () => (
    <Banner tone="warn">
      <rect className="lines" x="64" y="18" width="70" height="6" rx="3" />
      <rect className="lines" x="142" y="18" width="42" height="6" rx="3" />
      <rect className="lines" x="80" y="38" width="36" height="6" rx="3" />
      <rect className="surface" x="124" y="34" width="66" height="14" rx="4" />
      <path className="stroke" d={wave(125, 189, 56)} />
      <path className="stroke" d="M206 34v14" />
      <rect className="lines" x="64" y="64" width="24" height="6" rx="3" />
    </Banner>
  ),
};
export default update;
