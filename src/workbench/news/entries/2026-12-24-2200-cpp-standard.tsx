import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "The whole C++ standard library",
  text: "The Libraries panel now lists the headers of standard C++, from vector to coroutine, with examples and documentation.",
  details: [
    <>
      Open a <code>.cpp</code> file, then <b>Standard C++</b> in the{" "}
      <b>Libraries</b> panel. Each header shows the version of C++ it came with.
    </>,
    <>
      Every name of the library has a check that you can run yourself. What a
      web page can’t offer, such as threads, is marked.
    </>,
    <>
      Waiting with a time limit, <code>exit()</code> and folders now behave in
      C++ as they do on a desktop.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      <path className="lines" d="M60 26Q50 26 50 34T42 42Q50 42 50 50T60 58" />
      <circle className="surface" cx="92" cy="42" r="14" />
      <circle className="surface" cx="136" cy="42" r="14" />
      <circle className="surface" cx="180" cy="42" r="14" />
      <circle className="surface" cx="224" cy="42" r="14" />
      <path className="lines" d="M106 42H122M150 42H166M194 42H210" />
      <path className="lines" d="M92 37V47M87 42H97M131 42H141M136 37V47" />
      <path className="lines" d="M174 42L178 46L186 38M218 42L222 46L230 38" />
      <path
        className="lines"
        d="M256 26Q266 26 266 34T274 42Q266 42 266 50T256 58"
      />
    </Banner>
  ),
};
export default update;
