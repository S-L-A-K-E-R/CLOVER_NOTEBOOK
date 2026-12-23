import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./libraries.webp";

const bars = [16, 27, 21, 38, 32, 46];
const inputs = [22, 40, 58];
const outputs = [30, 50];

const update: Update = {
  title: "New C libraries",
  text: "Show pictures, play sound, draw bar charts and heatmaps, use SQLite databases, train neural networks and test your code. Open Libraries for an example of each.",
  details: [
    <>
      There is nothing to install. Insert a header from <b>Libraries</b>, or
      open an example and press <b>Run</b>.
    </>,
    <>
      Charts, pictures and sounds appear with the output of a program and under
      the cells of a notebook.
    </>,
    <>
      Everything runs in your browser, SQLite and the neural networks included.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      <Lines
        count={12}
        line={(t) => {
          const height = 34 * (1 - 2 * t);
          return `M104 40Q117 ${40 - height} 130 40T156 40T182 40T208 40`;
        }}
      />
      {bars.map((height, i) => (
        <rect
          key={i}
          className="solid"
          x={24 + i * 11}
          y={64 - height}
          width="7"
          height={height}
          rx="1.5"
          opacity={0.45 + i * 0.11}
        />
      ))}
      <path
        className="thin soft"
        d={inputs
          .flatMap((from) =>
            outputs.map((to) => `M232 ${from}L264 ${to}M264 ${to}L294 40`),
          )
          .join("")}
      />
      {inputs.map((y) => (
        <circle key={y} className="surface" cx="232" cy={y} r="5" />
      ))}
      {outputs.map((y) => (
        <circle key={y} className="surface" cx="264" cy={y} r="5" />
      ))}
      <circle className="solid" cx="294" cy="40" r="6" />
    </Banner>
  ),
  pictures: [{ src: picture, alt: "A heatmap drawn by a C program" }],
};
export default update;
