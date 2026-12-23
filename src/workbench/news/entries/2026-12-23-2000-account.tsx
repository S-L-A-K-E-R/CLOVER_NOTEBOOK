import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "See which GitHub account you use",
  text: "Once you are connected, your name and picture show in the GitHub panel and in the bar on the left.",
  details: [
    <>
      Click your picture above <b>Settings</b> to open your profile, choose
      repositories or sign out.
    </>,
  ],
  Banner: () => (
    <Banner tone="string">
      <Lines
        count={7}
        line={(t) =>
          `M160 41m-${30 + t * 150} 0a${30 + t * 150} ${30 + t * 150} 0 1 0 ${60 + t * 300} 0a${30 + t * 150} ${30 + t * 150} 0 1 0 -${60 + t * 300} 0`
        }
      />
      <circle className="solid" cx="160" cy="41" r="24" />
      <circle className="solid paper" cx="160" cy="34" r="8" />
      <path
        className="solid paper"
        d="M145 56a15 13 0 0 1 30 0a24 24 0 0 1 -30 0Z"
      />
    </Banner>
  ),
};
export default update;
