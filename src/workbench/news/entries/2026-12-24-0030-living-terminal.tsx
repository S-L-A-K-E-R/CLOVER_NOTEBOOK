import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "The empty terminal is alive",
  text: "Clovers, fireflies, dandelions and a vine take turns in the terminal while nothing runs.",
  details: [
    <>
      They make way for your output, and only stay on the right side when there
      is room beside it.
    </>,
    <>
      To turn them off, open <b>Settings</b> and choose <b>Terminal</b>.
    </>,
  ],
  Banner: () => (
    <Banner tone="accent">
      <path className="stroke" d="M24 24L32 32L24 40M42 40H58" />
      <path
        className="stroke"
        d="M0 72H320M232 72Q230 52 236 34M268 72Q270 60 266 50M196 72Q194 66 197 60"
      />
      <path
        className="stroke"
        d="M236 34C222 34 220 18 230 18Q236 18 236 34C236 18 252 16 252 25Q252 34 236 34C250 38 246 50 239 47Q234 44 236 34"
      />
      <path className="stroke" d="M266 50L258 44M266 50L274 43M266 50V40" />
      <path className="stroke" d="M112 40V44M110 42H114M160 24V28M158 26H162" />
    </Banner>
  ),
};
export default update;
