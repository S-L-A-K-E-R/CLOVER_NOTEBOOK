import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Animations at your pace",
  text: "Slow the animations down, speed them up or turn them off. The slider is in Settings, then Theme.",
  details: [
    <>
      <b>Very slow</b> and <b>Slow</b> make movement easier to follow.
    </>,
    <>
      <b>Instant</b> removes it, so everything opens and closes at once.
    </>,
    <>If your system asks for reduced motion, everything is instant already.</>,
  ],
  Banner: () => (
    <Banner tone="keyword">
      <Lines
        count={18}
        line={(t) => {
          const x = 20 + 280 * t * t;
          return `M${x} 0V80`;
        }}
      />
      <rect className="surface" x="70" y="29" width="180" height="22" rx="11" />
      <path className="stroke soft" d="M86 40H234" strokeWidth="4" />
      <circle className="solid" cx="196" cy="40" r="9" />
    </Banner>
  ),
};
export default update;
