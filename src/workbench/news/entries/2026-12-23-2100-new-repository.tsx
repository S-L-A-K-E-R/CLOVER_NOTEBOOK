import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Start a GitHub repository from Clover",
  text: "Create a repository in one click, or pick one of yours from the list. There are no links to copy anymore.",
  details: [
    <>
      Sign in under <b>GitHub</b> in the bar on the left, then choose{" "}
      <b>New repository</b>. It is private and opens at once.
    </>,
    <>
      <b>Advanced options</b> has what GitHub offers: a description, the owner,
      a README, a .gitignore, a license and the hash.
    </>,
    <>
      To open a public repository by its link, use <b>Advanced options</b> at
      the bottom of the panel.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      <Lines count={9} line={(t) => `M0 ${t * 80}H320`} />
      <rect className="surface" x="132" y="12" width="56" height="56" rx="14" />
      <path className="stroke" d="M160 26V54M146 40H174" />
    </Banner>
  ),
};
export default update;
