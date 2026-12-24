import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Rename anything in C++",
  text: "Rename a class, a method or a template once, and it changes in every file and notebook cell.",
  details: [
    <>
      A class changes with its constructors, and a method with those that
      override it. Another variable of the same name stays as it is.
    </>,
    <>
      Clang checks the result first. A name that would break your code is
      refused, and you see why.
    </>,
    <>
      <b>Go to definition</b> and <b>Find references</b> work in C++ too.
    </>,
  ],
  Banner: () => (
    <Banner tone="type">
      <path className="surface" d="M132 10H188V32H132Z" />
      <path className="lines" d="M142 21H178" />
      <path className="stroke" d="M160 32V42M80 52V42H240V52M160 42V52" />
      <path className="surface" d="M56 52H104V72H56Z" />
      <path className="lines" d="M66 62H94" />
      <path className="surface" d="M136 52H184V72H136Z" />
      <path className="lines" d="M146 62H174" />
      <path className="surface" d="M216 52H264V72H216Z" />
      <path className="lines" d="M226 62H254" />
    </Banner>
  ),
};
export default update;
