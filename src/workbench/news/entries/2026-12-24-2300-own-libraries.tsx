import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Our libraries, in every C program",
  text: "Charts, pictures and sound now work outside Clover Notebook too. Copy one file, and the same program builds in Code::Blocks, CLion, VS Code or Visual Studio.",
  details: [
    <>
      <code>plot.h</code>, <code>picture.h</code>, <code>sound.h</code> and{" "}
      <code>stats.h</code> are single files for C and C++, on Windows, macOS and
      Linux.
    </>,
    <>
      Outside Clover Notebook, a program saves its charts, pictures and sounds
      in a web page, <code>clover-output.html</code>.
    </>,
    <>
      <b>Use it in other programs</b> in the <b>Libraries</b> panel shows how to
      import each one.
    </>,
  ],
  Banner: () => (
    <Banner tone="number">
      <rect className="surface" x="54" y="20" width="60" height="44" rx="5" />
      <path
        className="lines"
        d="M64 54V44M74 54V34M84 54V40M94 54V28M104 54V36"
      />
      <path className="lines" d="M126 42H188M180 34L188 42L180 50" />
      <rect className="surface" x="200" y="14" width="66" height="24" rx="5" />
      <rect className="surface" x="200" y="46" width="66" height="24" rx="5" />
      <path className="lines" d="M210 26H232M210 58H244M254 22V30M254 54V62" />
    </Banner>
  ),
  link: {
    label: "See the libraries on GitHub",
    url: "https://github.com/clover-notebook/clover-libraries",
  },
};
export default update;
