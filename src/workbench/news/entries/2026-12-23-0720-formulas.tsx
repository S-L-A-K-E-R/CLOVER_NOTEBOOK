import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./formulas.webp";

const update: Update = {
  title: "Formulas and diagrams",
  text: "Markdown files now show math and Mermaid diagrams, written the same way as on GitHub.",
  details: [
    <>
      Write <code>$x^2$</code> in a sentence, or a formula of its own between{" "}
      <code>$$</code> or in a <code>math</code> code block.
    </>,
    <>
      A <code>mermaid</code> code block becomes a flowchart, a sequence, a
      timeline and more. A mistake in one is explained where it is.
    </>,
    <>After the first time, both also work offline.</>,
  ],
  Banner: () => (
    <Banner tone="type">
      <Lines
        count={14}
        line={(t) =>
          `M0 ${78 - t * 6}C90 ${78 - t * 10} 130 ${70 - t * 96} 170 ${70 - t * 96}S250 ${78 - t * 10} 320 ${78 - t * 6}`
        }
      />
      <path
        className="stroke"
        d="M66 20H34L52 40L34 60H66"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path className="stroke soft" d="M204 40H222M264 40H282" />
      <rect className="surface" x="162" y="27" width="42" height="26" rx="5" />
      <path className="surface" d="M243 19L264 40L243 61L222 40Z" />
      <circle className="solid" cx="291" cy="40" r="9" />
    </Banner>
  ),
  pictures: [
    {
      src: picture,
      alt: "A Markdown file with two formulas and a flowchart",
    },
  ],
};
export default update;
