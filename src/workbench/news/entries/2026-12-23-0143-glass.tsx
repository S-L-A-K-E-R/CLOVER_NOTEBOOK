import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./glass.webp";

const update: Update = {
  title: "A touch of glass",
  text: "Menus and code suggestions let the page behind them show through softly.",
  details: [
    <>
      The tint stays strong, so text is easy to read over code, charts and
      pictures.
    </>,
    <>Windows and side panels stay solid.</>,
    <>
      If your system asks for more contrast or less transparency, menus are
      solid too.
    </>,
  ],
  Banner: () => (
    <Banner tone="fn">
      <Lines
        count={16}
        line={(t) =>
          `M0 ${t * 80}C80 ${t * 80 - 34} 110 ${t * 80 + 34} 170 ${t * 80}S270 ${t * 80 - 30} 320 ${t * 80}`
        }
      />
      <circle className="solid" cx="122" cy="34" r="17" />
      <g transform="rotate(-6 170 40)">
        <rect
          className="surface"
          x="120"
          y="14"
          width="104"
          height="54"
          rx="8"
          fillOpacity="0.82"
        />
        <path
          className="stroke soft"
          d="M134 29H178M134 41H206M134 53H164"
          strokeWidth="3"
        />
        <path className="thin" d="M128 14.6H216" />
      </g>
    </Banner>
  ),
  pictures: [{ src: picture, alt: "The File menu open over a C program" }],
};
export default update;
