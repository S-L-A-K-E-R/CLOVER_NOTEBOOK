import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Create and switch branches",
  text: "Click the branch name at the top of Commit to switch to another branch of your repository, or to create a new one.",
  details: [
    <>
      A new branch starts from the files you have here. Changes you have not
      committed come along.
    </>,
    <>
      When you switch with uncommitted changes, choose <b>Leave</b> to find them
      again when you come back, or <b>Bring</b> to take them with you.
    </>,
  ],
  Banner: () => (
    <Banner tone="meta">
      <Lines count={9} line={(t) => `M0 ${t * 80}H320`} />
      <path
        className="stroke"
        d="M60 56H260M96 56C124 56 118 24 146 24H204C232 24 226 56 254 56"
      />
      <circle className="solid" cx="96" cy="56" r="6" />
      <circle className="solid" cx="160" cy="24" r="6" />
      <circle className="solid" cx="194" cy="24" r="6" />
      <circle className="solid" cx="254" cy="56" r="6" />
    </Banner>
  ),
};
export default update;
