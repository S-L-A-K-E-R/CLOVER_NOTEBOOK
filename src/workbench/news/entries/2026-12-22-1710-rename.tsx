import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./rename.webp";

const update: Update = {
  title: "Rename #define names",
  text: "Rename symbol also works on macros, and it follows a name through every cell of a notebook.",
  details: [
    <>
      It now covers every kind of C name, from variables and functions to the
      fields of a structure, in all files that share it.
    </>,
    <>
      Put the cursor on a name and press <kbd>F2</kbd>. You see each line that
      will change before anything does.
    </>,
    <>
      Clover refuses a new name that would clash or change what other code
      means.
    </>,
  ],
  Banner: () => (
    <Banner tone="meta">
      <Lines
        count={11}
        line={(t) => `M104 40C150 40 150 ${4 + t * 72} 196 ${4 + t * 72}H320`}
      />
      <rect className="surface" x="24" y="24" width="84" height="32" rx="6" />
      <text className="solid" x="66" y="45" textAnchor="middle">
        #define
      </text>
      {[14, 40, 66].map((y) => (
        <g key={y}>
          <rect
            className="surface"
            x="196"
            y={y - 10}
            width="66"
            height="20"
            rx="5"
          />
          <path className="stroke" d={`M206 ${y}H238`} />
          <path className="thin" d={`M246 ${y - 5}V${y + 5}`} />
        </g>
      ))}
    </Banner>
  ),
  pictures: [{ src: picture, alt: "The preview of a rename" }],
};
export default update;
