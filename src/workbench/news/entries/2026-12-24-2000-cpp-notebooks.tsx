import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Notebooks in C++",
  text: "Write a notebook in C++ and run it cell by cell. Objects, containers and lambdas stay alive from one cell to the next.",
  details: [
    <>
      Choose <b>C++</b> in the notebook toolbar, or when you create a notebook.
      Its name then ends in <code>.cppcnb</code> instead of <code>.ccnb</code>.
      The choice is saved with the file.
    </>,
    <>
      Templates and functions go in a <b>Declarations</b> cell.{" "}
      <code>&lt;iostream&gt;</code> is already included.
    </>,
  ],
  Banner: () => (
    <Banner tone="keyword">
      <rect className="surface" x="70" y="10" width="180" height="26" rx="5" />
      <rect className="surface" x="70" y="44" width="180" height="26" rx="5" />
      <path className="lines" d="M104 19H174M182 19H224M104 27H150" />
      <path className="lines" d="M104 53H156M164 53H236M104 61H192" />
      <path className="lines" d="M82 18L90 23L82 28ZM82 52L90 57L82 62Z" />
      <path className="lines" d="M250 23H282V57H250" />
    </Banner>
  ),
};
export default update;
