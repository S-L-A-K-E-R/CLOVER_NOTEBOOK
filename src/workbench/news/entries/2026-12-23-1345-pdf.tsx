import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./pdf.webp";

const update: Update = {
  title: "PDF viewer",
  text: "Keep a data sheet or a specification next to your code. PDFs now open as pages, and stay smooth when they are long.",
  details: [
    <>
      Press <kbd>Ctrl</kbd> <kbd>F</kbd> to search the whole file. You can also
      select text, copy it and follow links.
    </>,
    <>
      Zoom with the buttons, or with <kbd>Ctrl</kbd> and the mouse wheel.
    </>,
    <>
      The viewer is downloaded with the first PDF you open. After that it also
      works offline.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      <Lines
        count={16}
        line={(t) => `M${40 + t * 300} 0L${-20 + t * 300} 80`}
      />
      <path className="surface soft" d="M96 20H140V96H84V32Z" />
      <path className="surface soft" d="M224 20H268V96H212V32Z" />
      <path className="surface" d="M146 10H198V96H134V22Z" />
      <path className="stroke" d="M146 10V22H134" />
      <path className="stroke" d="M146 36H186M146 46H178" />
      <path className="stroke soft" d="M146 56H186M146 66H170" />
    </Banner>
  ),
  pictures: [
    {
      src: picture,
      alt: "A PDF with the matches of a search highlighted",
    },
  ],
};
export default update;
