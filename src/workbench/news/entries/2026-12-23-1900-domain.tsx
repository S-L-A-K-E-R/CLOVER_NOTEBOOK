import { repository } from "../../links";
import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Clover has its own address",
  text: "Clover now lives at ide.clover-notebook.net. Use this address from now on.",
  details: [
    <>
      Browsers keep files separately for each address. If an older Clover still
      opens at the old one, choose <b>File</b>, then <b>Export workspace ZIP</b>{" "}
      there, and open that ZIP here.
    </>,
    <>
      If you signed in with GitHub, sign in once more here. Your synced
      workspaces then come back by themselves.
    </>,
  ],
  Banner: () => (
    <Banner tone="accent">
      <Lines
        count={14}
        line={(t) => `M0 ${t * 160 - 40}L160 40L320 ${120 - t * 160}`}
      />
      <rect className="surface" x="66" y="24" width="188" height="32" rx="16" />
      <circle className="stroke" cx="84" cy="40" r="6" />
      <path className="stroke" d="M100 40H196" />
      <path className="stroke soft" d="M204 40H236" />
    </Banner>
  ),
  link: {
    label: "About the move",
    url: repository + "#hosting",
  },
};
export default update;
