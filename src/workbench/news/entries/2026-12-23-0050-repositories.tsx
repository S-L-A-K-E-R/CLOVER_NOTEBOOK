import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./repositories.webp";

const update: Update = {
  title: "Open your GitHub repositories",
  text: "Open a repository as a workspace, edit and run it, then commit your changes. Choose File, then Open GitHub repository.",
  details: [
    <>
      <b>Commit</b> in the bar on the left lists every file you changed.
      Describe the change and commit it to the branch.
    </>,
    <>
      If someone else changed the branch first, Clover commits nothing, tells
      you which files changed and keeps your work.
    </>,
    <>
      You connect with a key from your own GitHub account and choose which
      repositories it opens.
    </>,
  ],
  Banner: () => (
    <Banner tone="keyword">
      <Lines
        count={14}
        line={(t) =>
          `M0 ${56 + t * 26}H${70 + t * 14}C${104 + t * 10} ${56 + t * 26} ${100 + t * 14} ${24 + t * 26} ${136 + t * 10} ${24 + t * 26}H320`
        }
      />
      <path
        className="stroke"
        d="M0 56H320M70 56C104 56 100 24 136 24H200C236 24 232 56 266 56"
      />
      {[
        [40, 56],
        [104, 56],
        [146, 24],
        [190, 24],
        [168, 56],
      ].map(([x, y]) => (
        <circle key={x} className="surface" cx={x} cy={y} r="6" />
      ))}
      <circle className="solid paper" cx="268" cy="56" r="9" />
    </Banner>
  ),
  pictures: [
    { src: picture, alt: "The Commit panel with the changes of a repository" },
  ],
};
export default update;
