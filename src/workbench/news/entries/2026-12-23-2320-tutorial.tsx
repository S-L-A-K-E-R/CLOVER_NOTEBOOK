import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Learn notebooks with a notebook",
  text: "The new Notebook tutorial shows how cells work, with short examples that you run and change yourself.",
  details: [
    <>
      Open it under <b>Get started</b> on the start page, or in the <b>Help</b>{" "}
      menu.
    </>,
    <>
      It begins with a single <code>printf</code> and shows the same code as a
      normal program with <code>main</code>.
    </>,
    <>
      It ends with a complete notebook: functions, data, a table and a chart.
    </>,
  ],
  Banner: () => (
    <Banner tone="fn">
      <Lines
        count={16}
        line={(t) =>
          `M0 ${84 - t * 8}H${40 + t * 60}L${110 + t * 60} ${76 - t * 72}H320`
        }
      />
      <rect className="surface" x="34" y="50" width="62" height="20" rx="4" />
      <rect className="surface" x="129" y="32" width="62" height="20" rx="4" />
      <rect className="surface" x="224" y="14" width="62" height="20" rx="4" />
      <path
        className="solid"
        d="M42 55L50 60L42 65ZM137 37L145 42L137 47ZM232 19L240 24L232 29Z"
      />
      <path className="stroke soft" d="M58 60H86M153 42H181M248 24H276" />
    </Banner>
  ),
};
export default update;
