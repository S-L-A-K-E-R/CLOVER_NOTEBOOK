import { Banner } from "../Banner";
import type { Update } from "../updates";

// Where the hands of three clocks point, as hours and minutes.
const clocks = [
  { x: 62, hour: 19, minute: 10 },
  { x: 160, hour: 1, minute: 10 },
  { x: 258, hour: 9, minute: 10 },
];
const hand = (x: number, turn: number, length: number) =>
  `M${x} 41L${(x + Math.sin(turn * 2 * Math.PI) * length).toFixed(1)} ${(
    41 -
    Math.cos(turn * 2 * Math.PI) * length
  ).toFixed(1)}`;

const update: Update = {
  title: "Time zones and dates in C++",
  text: "std::chrono knows every time zone of the world, and reads dates from text.",
  details: [
    <>
      <code>std::chrono::zoned_time</code> shows a moment anywhere, with
      daylight saving time, also for past and future years. The official
      database is included, so it works without a connection.
    </>,
    <>
      <code>std::chrono::parse</code> reads a date or a time in the format that
      you choose, such as <code>%d/%m/%Y</code>.
    </>,
    <>
      The clocks for UTC with leap seconds, atomic time and GPS are there too,
      with <code>clock_cast</code> between them.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      {clocks.map(({ x, hour, minute }) => (
        <g key={x}>
          <circle className="surface" cx={x} cy="41" r="29" />
          <path
            className="lines"
            d={
              hand(x, ((hour % 12) + minute / 60) / 12, 14) +
              hand(x, minute / 60, 22)
            }
          />
        </g>
      ))}
    </Banner>
  ),
};
export default update;
