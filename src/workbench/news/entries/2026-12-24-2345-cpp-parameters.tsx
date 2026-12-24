import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Every parameter in C++",
  text: "Hold Ctrl on a call to see what it expects, also for methods, constructors, templates and lambdas.",
  details: [
    <>
      When several functions share a name, you see those that still fit what you
      wrote, with their defaults.
    </>,
    <>
      <b>Ctrl+Shift+Space</b> shows the same at the caret. In Settings you can
      have it appear by itself.
    </>,
    <>Suggestions in C++ are also about four times as fast.</>,
  ],
  Banner: () => (
    <Banner tone="fn">
      <path className="stroke" d="M78 16C66 28 66 52 78 64" />
      <path className="surface" d="M90 28H138V52H90Z" />
      <path className="lines" d="M100 40H128" />
      <path className="stroke" d="M148 54L145 60" />
      <path className="surface" d="M158 28H206V52H158Z" />
      <path className="lines" d="M168 36H196M168 44H186" />
      <path className="stroke" d="M216 54L213 60" />
      <path className="surface" d="M226 28H254V52H226Z" />
      <path className="stroke" d="M266 16C278 28 278 52 266 64" />
    </Banner>
  ),
};
export default update;
