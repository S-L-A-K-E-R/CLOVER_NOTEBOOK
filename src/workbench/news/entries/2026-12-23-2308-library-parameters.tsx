import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "See the parameters of library functions",
  text: "Hold Ctrl and point at a function to see its parameters, now also for libraries such as MPFR, OpenSSL and POSIX.",
  details: [
    <>
      <b>Ctrl</b> replaces Alt, which also opened the menu of some browsers. It
      works on the function’s name too, and <b>Ctrl+click</b> still goes to the
      definition.
    </>,
    <>
      Include a header such as <code>mpfr.h</code>, <code>curl/curl.h</code> or{" "}
      <code>SDL2/SDL.h</code> and Clover Notebook loads its list. This is help
      for writing: these libraries still do not run in the browser.
    </>,
    <>Headers in your project that also support C++ are now read completely.</>,
  ],
  Banner: () => (
    <Banner tone="fn">
      <Lines count={13} line={(t) => `M${t * 320} 0V80`} />
      <path className="stroke" d="M112 16Q92 40 112 64M208 16Q228 40 208 64" />
      <rect className="surface" x="122" y="28" width="22" height="24" rx="6" />
      <rect className="surface" x="149" y="28" width="22" height="24" rx="6" />
      <rect className="surface" x="176" y="28" width="22" height="24" rx="6" />
    </Banner>
  ),
};
export default update;
