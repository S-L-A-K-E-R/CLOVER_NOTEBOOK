import { Banner } from "../Banner";
import type { Update } from "../updates";

// Three files that lead to the renamed one.
const users = [14, 34, 54];

const update: Update = {
  title: "Rename a file, and its users follow",
  text: "Rename or move a file or a folder, and Clover Notebook corrects every place that names it.",
  details: [
    <>
      <code>#include</code> lines, file names in <code>fopen</code>, Makefiles,
      CMake and other project files, and links in Markdown all get the new path.
    </>,
    <>
      You see each line as it will be before you confirm, and can leave out the
      ones you don’t want.
    </>,
    <>
      A file that moves to another folder keeps finding the files that it
      includes itself.
    </>,
  ],
  Banner: () => (
    <Banner tone="fn">
      {users.map((y) => (
        <g key={y}>
          <path
            className="stroke"
            d={`M112 ${y + 6}C150 ${y + 6} 160 40 196 40`}
          />
          <rect
            className="surface"
            x="66"
            y={y}
            width="46"
            height="12"
            rx="3"
          />
          <path className="thin" d={`M73 ${y + 6}h22`} />
        </g>
      ))}
      <path className="surface" d="M196 18h30l14 14v32h-44z" />
      <path className="thin" d="M226 18v14h14M204 42h28M204 50h20" />
    </Banner>
  ),
};
export default update;
