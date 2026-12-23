import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./merging.webp";

const update: Update = {
  title: "Get changes from GitHub",
  text: "Bring in what others committed to a repository. Clover combines it with your own changes, and lets you choose when both touch the same lines.",
  details: [
    <>
      Open <b>Commit</b> in the bar on the left and choose <b>Get changes</b>.
      Your own changes stay, ready to commit.
    </>,
    <>
      If you changed the same lines, the file shows both versions. Keep yours,
      GitHub’s or both with a click.
    </>,
    <>
      You can now open any public repository from its link too, without an
      account.
    </>,
  ],
  Banner: () => (
    <Banner tone="type">
      <Lines
        count={18}
        line={(t) => {
          const y = 80 * t;
          return `M0 ${y}C90 ${y} 110 ${34 + 12 * t} 160 ${34 + 12 * t}H320`;
        }}
      />
      <path
        className="stroke"
        d="M0 14H50C110 14 104 40 160 40H320M0 66H50C110 66 104 40 160 40"
      />
      <circle className="surface" cx="44" cy="14" r="6" />
      <circle className="surface" cx="44" cy="66" r="6" />
      <circle className="solid paper" cx="166" cy="40" r="10" />
      <circle className="surface" cx="236" cy="40" r="6" />
    </Banner>
  ),
  pictures: [
    { src: picture, alt: "A conflict in a C file, with buttons to solve it" },
  ],
};
export default update;
