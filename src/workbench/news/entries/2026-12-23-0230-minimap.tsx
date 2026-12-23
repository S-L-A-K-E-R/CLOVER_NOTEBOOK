import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./minimap.webp";

const update: Update = {
  title: "See your whole file at a glance",
  text: "A minimap beside the scrollbar shows all of your code in small. Click it or drag it to move.",
  details: [
    <>
      A notebook has one minimap for all of its cells, with their text, outputs
      and charts.
    </>,
    <>
      <code>TODO</code>, <code>FIXME</code> and <code>BUG</code> keep their
      colors, so they are easy to spot.
    </>,
    <>
      Right-click it to choose its transparency and size, or to hide it. View,
      then Minimap, brings it back.
    </>,
  ],
  Banner: () => (
    <Banner tone="type">
      <Lines count={11} line={(t) => `M0 ${6 + t * 70}H${150 + 60 * t}`} />
      <path className="surface" d="M236 -4H296V84H236Z" />
      <path
        className="stroke soft"
        d="M244 8H268M250 16H284M250 24H274M244 32H252M244 48H276M250 56H288M250 64H270M244 72H252"
      />
      <path className="surface" d="M230 26H302V52H230Z" />
      <path className="stroke" d="M244 34H264M250 43H286" />
    </Banner>
  ),
  pictures: [
    { src: picture, alt: "A long C file with its minimap at the right edge" },
  ],
};
export default update;
