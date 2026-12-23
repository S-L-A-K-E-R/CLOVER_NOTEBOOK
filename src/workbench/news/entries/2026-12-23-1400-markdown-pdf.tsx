import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./markdown-pdf.webp";

const update: Update = {
  title: "Markdown to PDF",
  text: "Print a Markdown file or save it as a PDF. The pages look like the preview, with its formulas, diagrams and colored code.",
  details: [
    <>
      Use the download button above the file, or the <b>File</b> menu. For a
      PDF, choose <b>Save as PDF</b> in the print window.
    </>,
    <>
      Long code lines wrap, and wide formulas and tall diagrams shrink to fit
      the page.
    </>,
    <>
      <b>Download as web page</b> gives one file that opens in any browser, also
      offline.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      <Lines count={12} line={(t) => `M${200 + t * 120} 0V80`} />
      <path className="stroke soft" d="M44 26H92M44 40H104M44 54H80" />
      <path
        className="stroke"
        d="M128 40H164M154 30L164 40L154 50"
        strokeLinejoin="round"
      />
      <path className="surface soft" d="M206 4H252L266 18V70H206Z" />
      <path className="surface" d="M196 12H242L256 26V84H196Z" />
      <path className="stroke" d="M242 12V26H256M208 40H244M208 52H236" />
      <circle className="solid" cx="212" cy="26" r="4" />
    </Banner>
  ),
  pictures: [
    {
      src: picture,
      alt: "The export menu above a Markdown file, with Print or save as PDF first",
    },
  ],
};
export default update;
