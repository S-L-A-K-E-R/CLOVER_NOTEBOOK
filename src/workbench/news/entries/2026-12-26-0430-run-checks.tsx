import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Find the mistakes that hide",
  text: "Turn on the shield beside Run. A program then stops at its first mistake with memory or numbers, and you see the exact line.",
  details: [
    <>
      It catches writes past the end of an array or a <code>malloc</code>,
      memory used after <code>free</code>, null pointers, numbers that overflow
      and more.
    </>,
    <>
      <b>Problems</b> also shows how the program got there, and where the memory
      came from.
    </>,
    <>
      After the end, it lists memory that was never freed. It works in C, C++
      and notebooks.
    </>,
  ],
  Banner: () => (
    <Banner tone="type">
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          className="surface"
          x={56 + i * 26}
          y="30"
          width="22"
          height="22"
          rx="4"
        />
      ))}
      <path className="stroke" d="M168 28v26M168 41h22" strokeDasharray="3 4" />
      <path
        className="stroke"
        d="M208 24l14 5v11c0 9-6 15-14 18c-8-3-14-9-14-18V29z"
      />
      <path className="stroke" d="M202 41l4 4l8-9" />
    </Banner>
  ),
};
export default update;
