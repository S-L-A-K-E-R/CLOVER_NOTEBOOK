import { Banner } from "../Banner";
import type { Update } from "../updates";
import picture from "./print-code.webp";

const update: Update = {
  title: "Print your code",
  text: "Turn any file, or a whole project, into a PDF, a web page or pictures. A preview shows the finished pages while you choose their look.",
  details: [
    <>
      Press <kbd>Ctrl P</kbd>, or right-click files or a folder and choose{" "}
      <b>Print or export</b>.
    </>,
    <>
      Four designs, in light, dark or black and white. Line numbers, the border,
      a title page and more can be turned on and off.
    </>,
    <>Long lines continue on the next row, so nothing is cut off.</>,
  ],
  Banner: () => (
    <Banner tone="type">
      <path className="lines" d="M0 20H320M0 32H320M0 44H320M0 56H320" />
      <path className="surface soft" d="M206 30L244 18L262 74L224 86Z" />
      <path className="surface soft" d="M114 18L76 30L94 86L132 74Z" />
      <path className="surface" d="M136 10H176L186 20V86H136Z" />
      <path
        className="stroke"
        d="M144 26H168M144 36H178M150 46H174M150 56H166M144 66H172"
      />
      <path className="stroke soft" d="M228 38L242 34M231 48L249 42" />
      <path className="stroke soft" d="M92 38L106 42M88 48L106 53" />
    </Banner>
  ),
  pictures: [
    {
      src: picture,
      alt: "The print window with its options and a preview of a C file",
    },
  ],
};
export default update;
