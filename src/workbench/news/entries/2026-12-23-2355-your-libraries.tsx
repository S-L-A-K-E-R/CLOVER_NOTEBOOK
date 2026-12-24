import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Add your own C libraries",
  text: "Press + in the Libraries panel to add a library from your computer or GitHub. Then include its header, and Clover Notebook compiles and links it for you.",
  details: [
    <>
      Choose a folder, a ZIP, a repository or a folder of your workspace. The
      headers and C files are found for you, and every workspace in this browser
      can use the library.
    </>,
    <>
      To write your own, choose <b>Start from the example library</b>. It is a
      small, complete library to change.
    </>,
    <>
      The{" "}
      <a
        href="https://github.com/clover-notebook/website-ide/blob/main/docs/libraries.md"
        target="_blank"
        rel="noreferrer"
      >
        guide to libraries
      </a>{" "}
      explains what a library needs and what to do when one does not compile.
    </>,
  ],
  Banner: () => (
    <Banner tone="brand-heart">
      <Lines count={9} line={(t) => `M0 ${72 - t * 64}H320`} />
      <rect className="surface" x="96" y="18" width="16" height="50" rx="3" />
      <rect className="surface" x="116" y="26" width="20" height="42" rx="3" />
      <rect className="surface" x="140" y="14" width="14" height="54" rx="3" />
      <rect className="surface" x="158" y="22" width="18" height="46" rx="3" />
      <rect className="surface" x="196" y="18" width="30" height="50" rx="3" />
      <path className="stroke" d="M211 34V52M202 43H220M84 70H238" />
    </Banner>
  ),
};
export default update;
