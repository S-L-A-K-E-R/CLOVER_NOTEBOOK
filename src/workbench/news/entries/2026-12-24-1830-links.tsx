import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Links that open your code",
  text: "One link opens a public GitHub repository in Clover Notebook, ready to read, edit and run. No account needed.",
  details: [
    <>
      Right-click a file or a repository from GitHub and choose <b>Copy link</b>
      , then send it to anyone.
    </>,
    <>
      The code opens in a workspace of its own, so nobody’s files are touched.
    </>,
    <>
      Nothing runs by itself. If the code is not from Clover Notebook, you
      decide first whether you trust it.
    </>,
  ],
  Banner: () => (
    <Banner tone="type">
      <rect className="surface" x="34" y="18" width="84" height="44" rx="5" />
      <path className="lines" d="M46 32H84M46 41H100M46 50H72" />
      <rect className="surface" x="202" y="18" width="84" height="44" rx="5" />
      <path className="lines" d="M214 32H252M214 41H268M214 50H240" />
      <path
        className="lines"
        d="M152 32H142A8 8 0 0 0 142 48H152M168 32H178A8 8 0 0 1 178 48H168M150 40H170"
      />
      <path className="lines" d="M118 40H128M192 40H202" />
    </Banner>
  ),
};
export default update;
