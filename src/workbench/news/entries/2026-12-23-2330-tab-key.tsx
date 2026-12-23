import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "The Tab key works inside a line",
  text: "Press Tab before an equals sign and only what follows moves, so you can line up your code as in CLion and VS Code.",
  details: [
    <>
      With anything selected, even one letter, <b>Tab</b> indents the whole
      line. <b>Shift+Tab</b> moves it back.
    </>,
    <>
      On a blank line inside a block, <b>Tab</b> goes straight to the right
      depth.
    </>,
  ],
  Banner: () => (
    <Banner tone="number">
      <Lines count={11} line={(t) => `M${t * 320} 0V80`} />
      <path className="stroke" d="M32 24H96M32 40H72M32 56H112" />
      <path className="stroke" d="M192 24H256M192 40H280M192 56H240" />
      <path className="stroke" d="M136 40H164M154 30L164 40L154 50" />
    </Banner>
  ),
};
export default update;
