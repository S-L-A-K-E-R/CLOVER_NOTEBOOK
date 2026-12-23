import { repository } from "../../links";
import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "A new address",
  text: "Clover moved to clover-notebook.github.io/IDE_website. Files saved at the old address stay in the browser for that address.",
  details: [
    <>
      To bring your work along, open the old address if it still works, choose{" "}
      <b>File</b>, then <b>Export workspace ZIP</b>. Open that ZIP here.
    </>,
  ],
  Banner: () => (
    <Banner tone="fn">
      <Lines
        count={11}
        line={(t) => {
          const r = 62 * Math.cos(Math.PI * t);
          return `M250 -22A${Math.abs(r)} 62 0 0 ${r > 0 ? 1 : 0} 250 102`;
        }}
      />
      <Lines
        count={9}
        line={(t) => {
          const y = -18 + t * 116;
          const half = Math.sqrt(Math.max(0, 62 ** 2 - (y - 40) ** 2));
          return `M${250 - half} ${y}H${250 + half}`;
        }}
      />
      <circle className="stroke soft" cx="46" cy="52" r="5" />
      <path
        className="stroke"
        d="M56 47C96 18 160 14 212 33"
        strokeDasharray="1 7"
      />
      <path
        className="solid paper"
        d="M228 56C216 42 212 36 212 29A16 16 0 0 1 244 29C244 36 240 42 228 56Z"
      />
      <circle cx="228" cy="29" r="5.5" fill="var(--bg)" />
    </Banner>
  ),
  link: {
    label: "About the move",
    url: repository + "#hosting",
  },
};
export default update;
