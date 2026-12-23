import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import diagram from "./code-map.webp";
import editor from "./visual-editor.webp";

const update: Update = {
  title: "From code to blocks and back",
  text: "Trace a function on a map, then open it as connected blocks. You can also build a whole program on a blank board.",
  details: [
    <>
      Open <b>Code map</b> beside the tabs. Select a function to see where it is
      called and what each argument supplies.
    </>,
    <>
      Choose <b>Edit visually</b> to connect values, reorder steps and open
      branches. To start fresh, choose <b>New file</b> and check{" "}
      <b>Start with blocks in an empty file</b>.
    </>,
    <>
      <b>Review code</b> compares the draft with your original. Download a copy
      or apply it to the file or cell. History keeps the change.
    </>,
  ],
  Banner: () => (
    <Banner tone="accent">
      <Lines
        count={13}
        line={(t) =>
          `M-4 ${10 + 60 * t}C62 ${10 + 60 * t} 66 ${72 - 64 * t} 160 40S270 ${70 - 60 * t} 324 ${70 - 60 * t}`
        }
      />
      <rect className="surface" x="65" y="18" width="56" height="44" rx="6" />
      <path
        className="stroke"
        d="M84 33L77 40L84 47M97 30L89 50M102 33L109 40L102 47"
      />
      <path className="stroke" d="M131 34H167L161 28M167 46H131L137 52" />
      <path
        className="stroke"
        d="M204 20C223 20 212 36 231 36M204 60C223 60 212 44 231 44"
      />
      {[10, 50].map((y) => (
        <g key={y}>
          <rect
            className="surface"
            x="177"
            y={y}
            width="27"
            height="20"
            rx="4"
          />
          <circle className="solid" cx="204" cy={y + 10} r="3" />
        </g>
      ))}
      <rect className="surface" x="231" y="25" width="29" height="30" rx="4" />
      <circle className="solid" cx="231" cy="36" r="2.5" />
      <circle className="solid" cx="231" cy="44" r="2.5" />
      <path className="stroke" d="M241 40H251M246 35V45" />
    </Banner>
  ),
  pictures: [
    {
      src: diagram,
      alt: "The score function between its caller main and the double_score function it calls",
    },
    {
      src: editor,
      alt: "The same function as blocks that subtract misses from hits and test the result",
    },
  ],
};
export default update;
