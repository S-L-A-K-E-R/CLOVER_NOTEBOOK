import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Your own libraries, now in C++",
  text: "Add libraries such as nlohmann/json or fmt from GitHub, or one you wrote yourself. Then include their headers in your C++ programs.",
  details: [
    <>
      Press <b>+</b> beside <b>Your libraries</b>. Headers such as{" "}
      <code>.hpp</code>, C++ files and the standard they need are found for you.
    </>,
    <>
      To write your own, start from the example library in C or C++. The one in
      C++ has classes, a template and exceptions.
    </>,
    <>
      A <code>.c</code> file with C++ in it now offers to become a{" "}
      <code>.cpp</code> file, with one click.
    </>,
  ],
  Banner: () => (
    <Banner tone="number">
      <path className="surface" d="M84 24L112 12L140 24V52L112 66L84 52Z" />
      <path className="lines" d="M84 24L112 37L140 24M112 37V66" />
      <path className="stroke" d="M152 39H168M160 31V47M176 39H192M184 31V47" />
      <path className="surface" d="M204 24L232 12L260 24V52L232 66L204 52Z" />
      <path className="lines" d="M204 24L232 37L260 24M232 37V66" />
    </Banner>
  ),
};
export default update;
