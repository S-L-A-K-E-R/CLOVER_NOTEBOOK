import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./tabs.webp";

const tab = "V30Q0 24 6 24H54Q60 24 60 30V60";

const update: Update = {
  title: "Arrange your tabs",
  text: "Drag a file's tab to put it where you want. Ctrl+click or Shift+click selects several tabs to move them together.",
  details: [
    <>
      Right-click a selection for actions on the whole group. Press{" "}
      <kbd>Esc</kbd> or click elsewhere to clear it.
    </>,
    <>
      The Explorer now sorts folders and files by name, so they stay where you
      expect them.
    </>,
  ],
  Banner: () => (
    <Banner tone="number">
      <Lines count={9} line={(t) => `M0 ${62 + t * 18}H320`} />
      <path className="thin" d="M0 60H320" />
      {[18, 84, 230].map((x) => (
        <g key={x} transform={`translate(${x})`}>
          <path className="surface soft" d={`M0 60${tab}`} />
          <path className="stroke soft" d="M14 42H40" />
        </g>
      ))}
      <g className="lines">
        <path d="M118 22H150M106 30H148M122 38H146" />
      </g>
      <g transform="translate(156 -9) rotate(5 30 40)">
        <path className="surface" d={`M0 60${tab}Z`} />
        <circle className="solid" cx="14" cy="42" r="4" />
        <path className="stroke" d="M26 42H46" />
      </g>
    </Banner>
  ),
  pictures: [{ src: picture, alt: "Two selected tabs among five open files" }],
};
export default update;
