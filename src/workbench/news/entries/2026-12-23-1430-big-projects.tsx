import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Big projects stay fast",
  text: "Projects with a thousand files and notebooks with two hundred cells now open quickly, and typing in them stays smooth.",
  details: [
    <>
      The Explorer and the outline draw only the rows near the part you see, and
      a notebook prepares its editors just before you reach them.
    </>,
    <>
      Nothing else changes: search, shortcuts, the minimap and undo work
      everywhere, as before.
    </>,
  ],
  Banner: () => (
    <Banner tone="number">
      <Lines
        count={18}
        line={(t) => `M${150 - 40 * Math.sin(t * Math.PI)} ${t * 80}H320`}
      />
      <rect className="surface" x="136" y="22" width="112" height="36" rx="6" />
      <path className="stroke" d="M148 32H206M148 40H228M148 48H190" />
    </Banner>
  ),
};
export default update;
