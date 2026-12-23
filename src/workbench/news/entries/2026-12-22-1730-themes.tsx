import { themeIds, themes } from "../../../themes";
import { Banner } from "../Banner";
import type { Update } from "../updates";
import picture from "./themes.webp";

const width = 320 / themeIds.length;

const update: Update = {
  title: "Themes and custom colors",
  text: "Monokai Soft joins Light and Dark. Change the background, accent and syntax colors in Settings.",
  details: [
    <>
      Since then, Gray, Nord, Dracula, One Dark, Solarized Dark and Solarized
      Light have joined too, followed by more light themes.
    </>,
    <>
      Each theme remembers its own colors. You can reset one color or all of
      them.
    </>,
    <>
      The theme button on the left switches between the light and the dark theme
      you used last.
    </>,
  ],
  // The real colors of every theme, side by side.
  Banner: () => (
    <Banner tone="accent">
      {themeIds.map((id, i) => {
        const { colors } = themes[id];
        return (
          <g key={id} transform={`translate(${i * width}) skewX(-14)`}>
            <rect
              x={i ? 0 : -30}
              width={width + 60}
              height="80"
              fill={colors.bg}
            />
            {[colors.accent, colors.keyword, colors.fn, colors.number].map(
              (color, line) => (
                <rect
                  key={line}
                  x={width / 2 - 1}
                  y={18 + line * 12}
                  width={[18, 12, 20, 9][(line + i) % 4]}
                  height="5"
                  rx="2.5"
                  fill={color}
                />
              ),
            )}
          </g>
        );
      })}
    </Banner>
  ),
  pictures: [{ src: picture, alt: "The theme settings" }],
};
export default update;
