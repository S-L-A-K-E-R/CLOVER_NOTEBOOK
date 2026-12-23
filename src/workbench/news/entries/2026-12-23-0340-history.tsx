import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./history.webp";

const update: Update = {
  title: "A history of every change",
  text: "History now says what happened to each file, with a symbol for each kind of change. Click a line to go back to it.",
  details: [
    <>
      Edits show how many lines were added and removed. Renamed, moved,
      formatted, imported and deleted files have their own lines.
    </>,
    <>
      Going back is safe: the version you had stays in the list, so you can
      return to it.
    </>,
    <>
      To compare two versions, point at a line and open it as a copy with the
      button on its right.
    </>,
  ],
  Banner: () => (
    <Banner tone="doc-comment">
      <Lines
        count={14}
        line={(t) => {
          const r = 34 + t * 150;
          return `M${160 - r} 40a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
        }}
      />
      <circle className="surface" cx="160" cy="40" r="24" />
      <path className="stroke" d="M160 27V40L169 45" />
      <path className="stroke" d="M136 33V22M136 33H147" />
    </Banner>
  ),
  pictures: [
    { src: picture, alt: "History with a symbol and details on every line" },
  ],
};
export default update;
