import { Banner } from "../Banner";
import type { Update } from "../updates";

// The stops of a path across the banner.
const stops = [
  { x: 48, y: 52 },
  { x: 122, y: 26 },
  { x: 196, y: 54 },
  { x: 270, y: 28 },
];

const update: Update = {
  title: "A guided tour",
  text: "New here, or looking for something? A short tour shows where everything is.",
  details: [
    <>
      It lights up one part of the window after the other: files, Run, the
      terminal, libraries, GitHub and more. Leave it whenever you like.
    </>,
    <>
      It is offered once, on a first visit. Later, start it from{" "}
      <b>Get started</b> on the start page, the <b>Help</b> menu or{" "}
      <b>Settings</b>.
    </>,
  ],
  Banner: () => (
    <Banner tone="accent">
      <path
        className="thin soft"
        strokeDasharray="2 6"
        d="M-8 24C14 30 22 50 48 52S92 28 122 26 168 54 196 54 242 30 270 28 312 40 330 50"
      />
      {stops.map(({ x, y }, i) => (
        <g key={x}>
          {i === 1 && <circle className="thin soft" cx={x} cy={y} r="19" />}
          <circle className="surface" cx={x} cy={y} r="12" />
          <circle className="solid" cx={x} cy={y} r={i === 1 ? 5 : 2} />
        </g>
      ))}
    </Banner>
  ),
};
export default update;
