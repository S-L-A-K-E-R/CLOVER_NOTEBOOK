import { themeIds, themes } from "../../../themes";
import { Banner } from "../Banner";
import type { Update } from "../updates";
import picture from "./light-themes.webp";

const light = themeIds.filter((id) => themes[id].scheme === "light");

const update: Update = {
  title: "Four more light themes",
  text: "Meadow, One Light, Catppuccin Latte and Rosé Pine Dawn join Light and Solarized Light.",
  details: [
    <>
      <b>Settings → Theme</b> now lists the light themes and the dark themes
      apart.
    </>,
    <>
      Meadow is Clover Notebook’s own: a pale leaf green, with the colors of
      flowers for the code.
    </>,
  ],
  // Rays of a low sun, each in the real colors of one light theme.
  Banner: () => (
    <Banner tone="accent">
      {light.map((id, i) => {
        const { colors } = themes[id];
        const at = (ray: number) => (ray / light.length) * 640 - 160;
        return (
          <g key={id}>
            <path d={`M160 110L${at(i)} 0H${at(i + 1)}Z`} fill={colors.bg} />
            <path
              d={`M160 110L${at(i + 0.45)} 0H${at(i + 0.55)}Z`}
              fill={colors.keyword}
            />
          </g>
        );
      })}
      <circle className="surface" cx="160" cy="92" r="42" />
      <circle className="solid" cx="160" cy="92" r="34" />
    </Banner>
  ),
  pictures: [
    { src: picture, alt: "Light and dark themes apart in the settings" },
  ],
};
export default update;
