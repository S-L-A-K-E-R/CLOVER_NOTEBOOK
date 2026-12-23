import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./github-panel.webp";

const update: Update = {
  title: "All your repositories in the side bar",
  text: "GitHub in the bar on the left lists your repositories. Click the one you want to work on.",
  details: [
    <>
      <b>In Clover</b> holds the repositories you opened, and shows which have
      changes you have not committed yet.
    </>,
    <>
      <b>On GitHub</b> lists all the others. Nothing is downloaded until you
      open one, so your Explorer stays tidy.
    </>,
    <>
      Finished with one? Choose <b>Remove from Clover</b> in its menu. It stays
      on GitHub, and Clover warns you if you would lose changes.
    </>,
  ],
  Banner: () => (
    <Banner tone="type">
      <Lines count={9} line={(t) => `M0 ${8 + t * 72}H320`} />
      {[14, 34, 54].map((y, i) => (
        <g key={y}>
          <rect
            className={i ? "surface" : "solid"}
            x={96 + i * 12}
            y={y}
            width="128"
            height="14"
            rx="5"
          />
          <circle
            className={i ? "stroke" : "solid paper"}
            cx={106 + i * 12}
            cy={y + 7}
            r="3"
          />
        </g>
      ))}
    </Banner>
  ),
  pictures: [
    {
      src: picture,
      alt: "The GitHub panel, with two opened repositories above the others",
    },
  ],
};
export default update;
