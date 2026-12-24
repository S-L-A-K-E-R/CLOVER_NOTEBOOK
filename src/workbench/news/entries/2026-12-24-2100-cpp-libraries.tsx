import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Every library in C++",
  text: "Charts, games, physics, databases and neural networks now work from C++ as well as from C, each with an example.",
  details: [
    <>
      The switch <b>C | C++</b> in the <b>Libraries</b> panel follows the file
      you have open. <b>Example</b> opens a program in that language.
    </>,
    <>
      More than 2,000 features of the libraries are checked in C++ before each
      release. You can run the same checks in the panel.
    </>,
  ],
  Banner: () => (
    <Banner tone="number">
      <rect className="surface" x="62" y="12" width="46" height="56" rx="4" />
      <rect className="surface" x="114" y="12" width="46" height="56" rx="4" />
      <rect className="surface" x="166" y="12" width="46" height="56" rx="4" />
      <rect className="surface" x="218" y="12" width="46" height="56" rx="4" />
      <path className="lines" d="M72 56V44M80 56V32M88 56V38M96 56V24" />
      <path className="lines" d="M124 48Q131 20 137 40T150 30" />
      <path className="lines" d="M176 34H202M189 21V47M176 58H202" />
      <path className="lines" d="M228 34H238M233 29V39M244 34H254M249 29V39" />
      <path className="lines" d="M52 72H274" />
    </Banner>
  ),
};
export default update;
