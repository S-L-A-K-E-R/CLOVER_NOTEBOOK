import { Banner } from "../Banner";
import type { Update } from "../updates";
import picture from "./languages.webp";

const update: Update = {
  title: "Clover Notebook in your language",
  text: "The whole interface now speaks French, Spanish, Italian, German, Portuguese, Russian, Chinese, Japanese, Korean and Arabic, besides English.",
  details: [
    <>
      It starts in the language of your browser. Choose another one at the
      bottom of the start page or in <b>Settings</b>.
    </>,
    <>
      In Arabic, everything runs from right to left, except your code, charts
      and terminal output.
    </>,
    <>Your files stay as they are. Messages from Clang remain in English.</>,
  ],
  Banner: () => (
    <Banner tone="string">
      <circle className="surface" cx="160" cy="50" r="34" />
      <path
        className="stroke"
        d="M126 50H194M160 16V84M131 33H189M131 67H189"
      />
      <ellipse className="stroke" cx="160" cy="50" rx="15" ry="34" />
      <path className="surface soft" d="M40 26H96V54H62L52 64V54H40Z" />
      <path className="surface soft" d="M280 42H224V70H258L268 80V70H280Z" />
      <path className="stroke soft" d="M50 36H86M50 44H74" />
      <path className="stroke soft" d="M270 52H234M270 60H246" />
    </Banner>
  ),
  pictures: [
    {
      src: picture,
      alt: "A notebook with the interface in Arabic, laid out from right to left",
    },
  ],
};
export default update;
