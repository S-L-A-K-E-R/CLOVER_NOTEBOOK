import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

// Positions along the curve, closer together as the movement slows down.
const trail = [
  [44, 66, 5],
  [92, 45, 6],
  [142, 29, 7.5],
  [190, 21, 9],
];

const update: Update = {
  title: "Smooth animations",
  text: "Panels, tabs, folders, menus and theme colors now glide into place. To keep everything still, turn on reduced motion in your system settings.",
  details: [
    <>
      Animations never make you wait. A click takes effect at once and only the
      picture follows, in less than a fifth of a second.
    </>,
    <>
      When you move the terminal to another side of the window, it travels
      there.
    </>,
  ],
  Banner: () => (
    <Banner tone="meta">
      <Lines
        count={16}
        line={(t) =>
          `M0 ${84 + t * 40}C${70 + t * 40} ${40 + t * 40} ${120 + t * 40} ${16 + t * 40} 320 ${17 + t * 66}`
        }
      />
      {trail.map(([x, y, r], i) => (
        <circle
          key={x}
          className="solid"
          cx={x}
          cy={y}
          r={r}
          opacity={0.12 + i * 0.13}
        />
      ))}
      <circle className="solid" cx="236" cy="18" r="11" />
    </Banner>
  ),
};
export default update;
