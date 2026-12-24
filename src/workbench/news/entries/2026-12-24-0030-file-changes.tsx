import { Banner } from "../Banner";
import type { Update } from "../updates";
import picture from "./file-changes.webp";

const update: Update = {
  title: "See what changed before you commit",
  text: "Click a file in the Commit panel to see your changes in color: green for new lines, yellow for changed ones and red for what was there before.",
  details: [
    <>
      The arrows above the code go from change to change. You can keep editing,
      and the colors follow.
    </>,
    <>A notebook shows only the cells that changed, without their outputs.</>,
    <>Deleted files can be opened too, to check what the commit takes away.</>,
  ],
  Banner: () => (
    <Banner tone="string">
      <path
        className="stroke soft"
        d="M70 12H176M70 24H214M70 60H190M70 72H150"
      />
      <rect className="surface" x="52" y="31" width="216" height="22" rx="4" />
      <rect className="solid" x="52" y="31" width="4" height="22" rx="2" />
      <rect className="solid" x="70" y="39" width="92" height="6" rx="3" />
      <path className="stroke" d="M172 42H206M244 37V47M239 42H249" />
    </Banner>
  ),
  pictures: [
    {
      src: picture,
      alt: "A C file with new lines in green, a changed line in yellow and removed lines in red",
    },
  ],
};
export default update;
