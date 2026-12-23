import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./folders.webp";

const folder = "M0 6Q0 0 6 0H20L27 8H58Q64 8 64 14V40Q64 46 58 46H6Q0 46 0 40Z";

const update: Update = {
  title: "Folders in the Explorer",
  text: "Sort files into folders, drag them to move them, and right-click anything for more actions.",
  details: [
    <>
      Type a path such as <code>src/list.c</code> as the name of a new file, and
      the folder is created too.
    </>,
    <>
      Include headers by path, and open data files by path from your programs.
    </>,
    <>
      A ZIP keeps its folders, both when you open one and when you export your
      workspace.
    </>,
  ],
  Banner: () => (
    <Banner tone="warn">
      <Lines
        count={18}
        line={(t) => {
          const x = 128 + t * 200;
          const y = 17 - t * 24;
          return `M${x} ${y + 6}q0 -6 6 -6h14l7 8h31q6 0 6 6v26q0 6 -6 6h-52q-6 0 -6 -6z`;
        }}
      />
      <g transform="translate(128 17)">
        <path className="surface" d={folder} />
        <path className="thin soft" d="M0 17H64" />
      </g>
      <g transform="rotate(-9 78 40)">
        <path className="surface" d="M62 20H84L94 30V60H62Z" />
        <path className="thin" d="M84 20V30H94" />
        <text className="solid" x="73" y="51">
          C
        </text>
      </g>
      <path className="stroke" d="M106 40H118M113 35L118 40L113 45" />
    </Banner>
  ),
  pictures: [
    { src: picture, alt: "The Explorer with folders and its right-click menu" },
  ],
};
export default update;
