import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./zoom.webp";

const update: Update = {
  title: "Zoom and large screens",
  text: "The interface grows with your window. Choose View, then Zoom to make it larger or smaller.",
  details: [
    <>
      Zoom goes from 70% to 200% and covers everything, code included. Click the
      percentage to return to 100%.
    </>,
    <>
      On windows wider than 1600 pixels, text, icons and panels grow by
      themselves, and notebooks use more of the width.
    </>,
    <>Clover remembers your zoom, apart from the zoom of the browser.</>,
  ],
  Banner: () => (
    <Banner tone="doc-comment">
      <Lines
        count={13}
        line={(t) => {
          const w = 44 + t * t * 300;
          const h = w * 0.58;
          return `M${160 - w / 2} ${40 - h / 2}h${w}v${h}h${-w}z`;
        }}
      />
      <rect className="surface" x="138" y="27" width="44" height="26" rx="3" />
      <path className="stroke" d="M160 34V46M154 40H166" />
      <path
        className="stroke"
        d="M88 14H76V26M76 14L92 24M232 66H244V54M244 66L228 56"
      />
    </Banner>
  ),
  pictures: [{ src: picture, alt: "The zoom buttons in the View menu" }],
};
export default update;
