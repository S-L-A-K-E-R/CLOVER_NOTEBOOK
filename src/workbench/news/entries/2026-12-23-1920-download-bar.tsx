import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Downloads you can watch",
  text: "While a GitHub repository opens, a small ASCII picture fills up beside the number of files, and each download brings another one.",
  details: [
    <>
      A vine grows, clovers come up, a caterpillar eats its way through or a C
      program gets typed, in the colors of your theme.
    </>,
    <>
      They follow the animation speed in <b>Settings</b>, and stand still if you
      turn animations off.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      <path className="stroke" d="M58 26H48V54H58M262 26H272V54H262" />
      {Array.from({ length: 13 }, (_, i) => (
        <path
          key={i}
          className={i < 8 ? "stroke" : "stroke soft"}
          d={
            i < 8
              ? `M${68 + i * 15} 36h8m-8 8h8`
              : i === 8
                ? "M186 32l10 8l-10 8"
                : `M${68 + i * 15} 40h6`
          }
        />
      ))}
    </Banner>
  ),
};
export default update;
