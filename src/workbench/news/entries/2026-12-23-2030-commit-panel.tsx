import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Commits with a title and a description",
  text: "Give a commit a short title, and explain it below if you need to. The Commit panel also has a new look.",
  details: [
    <>
      The top of the panel names your repository and branch. Click it to open
      the repository on GitHub, or <b>Get changes</b> to refresh your copy.
    </>,
    <>
      Press Enter in the title to go to the description, and Ctrl+Enter to
      commit.
    </>,
  ],
  Banner: () => (
    <Banner tone="fn">
      <Lines count={16} line={(t) => `M${t * 320} 0V80`} />
      <rect className="surface" x="98" y="14" width="124" height="52" rx="7" />
      <rect className="solid" x="108" y="23" width="62" height="6" rx="3" />
      <path className="stroke" d="M98 37H222M108 47H206M108 56H180" />
    </Banner>
  ),
};
export default update;
