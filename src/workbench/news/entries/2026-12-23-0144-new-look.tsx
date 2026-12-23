import { BrandMark } from "../../../ui/Brand";
import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./new-look.webp";

const update: Update = {
  title: "A new look",
  text: "Clover has its own logo and colors. Light and Dark are redrawn around them, and your own color changes stay as they were.",
  details: [
    <>
      The logo is a C that holds a four-leaf clover. It keeps its mint or jade
      green in every theme.
    </>,
    <>
      While a notebook is open, <b>NOTEBOOK</b> slides out beside the name in
      the top bar.
    </>,
    <>
      The other themes, such as Nord and Dracula, keep their own colors. Pick
      one in <b>Settings</b>, then <b>Theme</b>.
    </>,
  ],
  Banner: () => (
    <Banner tone="brand-heart">
      <Lines
        count={20}
        line={(t) => {
          const r = 34 + t * 150;
          const lean = 20 + t * 46;
          return `M${160 - r} ${40 + lean}C${160 - r / 2} ${40 - r} ${160 + r / 2} ${40 + r} ${160 + r} ${40 - lean}`;
        }}
      />
      <svg x="136" y="12" width="48" height="56">
        <BrandMark />
      </svg>
    </Banner>
  ),
  pictures: [{ src: picture, alt: "The start page in Dark and in Light" }],
};
export default update;
