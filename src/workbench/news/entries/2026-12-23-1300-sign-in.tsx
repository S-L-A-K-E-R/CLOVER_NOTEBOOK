import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Sign in with GitHub",
  text: "Sync your workspaces and open your repositories after a simple sign-in. There is no key to create or keep anymore.",
  details: [
    <>
      Choose <b>File</b>, then <b>Sync with GitHub</b> or{" "}
      <b>Open GitHub repository</b>, and sign in.
    </>,
    <>
      You choose on GitHub which repositories Clover can use: all of them, or
      only some.
    </>,
    <>
      Your code still goes straight from your browser to GitHub. Keys you
      already use keep working.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      <Lines
        count={16}
        line={(t) => {
          const r = 22 + t * 150;
          return `M${160 - r} 80A${r} ${r} 0 0 1 ${160 + r} 80`;
        }}
      />
      <rect className="surface" x="138" y="34" width="44" height="34" rx="6" />
      <path className="stroke" d="M147 34V26A13 13 0 0 1 173 26" />
      <circle className="solid paper" cx="160" cy="48" r="5" />
      <path className="stroke" d="M160 50V59" />
    </Banner>
  ),
};
export default update;
