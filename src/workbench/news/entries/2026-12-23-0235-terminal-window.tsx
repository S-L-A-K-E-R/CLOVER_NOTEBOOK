import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./terminal-window.webp";

const update: Update = {
  title: "The terminal in its own window",
  text: "Move the terminal to a second screen and keep the whole main window for your code. It stays connected to your program.",
  details: [
    <>
      Choose the terminal's position button, then <b>New window</b>.
    </>,
    <>
      Type input, run with <kbd>F8</kbd> and stop with <kbd>Shift + F8</kbd>{" "}
      there. Charts, problems and the other tabs move along.
    </>,
    <>
      Press the pin to keep that window above all others. Close it to put the
      terminal back in its place.
    </>,
  ],
  Banner: () => (
    <Banner tone="fn">
      <Lines
        count={12}
        line={(t) =>
          `M0 ${8 + t * 30}C110 ${8 + t * 30} 190 ${50 + t * 26} 320 ${46 + t * 26}`
        }
      />
      <g className="soft">
        <rect className="surface" x="34" y="14" width="96" height="54" rx="5" />
        <path className="stroke" d="M46 30H84M54 41H104M54 52H90" />
      </g>
      <path className="thin" d="M134 41H172" strokeDasharray="1 5" />
      <rect className="surface" x="176" y="22" width="92" height="48" rx="5" />
      <path className="thin" d="M176 33H268" />
      <path className="stroke" d="M188 43L195 49L188 55M202 56H224" />
    </Banner>
  ),
  pictures: [
    {
      src: picture,
      alt: "A program in the main window and its terminal in a second window",
    },
  ],
};
export default update;
