import { Banner, Lines } from "../Banner";
import type { Update } from "../updates";
import picture from "./sync.webp";

const update: Update = {
  title: "Sync with GitHub",
  text: "Keep your workspaces in a private repository on your own GitHub account and open them on any device. Choose File, then Sync with GitHub.",
  details: [
    <>
      Clover syncs a few seconds after you stop typing. Without a connection you
      keep working, and it sends the changes later.
    </>,
    <>If two devices change the same file, both versions are kept.</>,
    <>
      There is no Clover server. Your browser talks to GitHub directly, and
      Clover refuses to sync to a public repository.
    </>,
  ],
  Banner: () => (
    <Banner tone="type">
      <Lines count={14} line={(t) => `M84 40Q160 ${-62 + t * 204} 236 40`} />
      <rect className="surface" x="34" y="18" width="62" height="38" rx="4" />
      <path className="stroke" d="M26 62H104" />
      <path className="stroke soft" d="M44 30H66M44 38H80M44 46H58" />
      <rect className="surface" x="232" y="12" width="34" height="56" rx="5" />
      <path className="stroke soft" d="M240 26H256M240 34H258M240 42H250" />
      <circle className="surface" cx="160" cy="40" r="15" />
      <path
        className="stroke"
        d="M153 37A7.5 7.5 0 0 1 167 37M167 32V37H162M167 43A7.5 7.5 0 0 1 153 43M153 48V43H158"
      />
    </Banner>
  ),
  pictures: [{ src: picture, alt: "The sync window, up to date" }],
};
export default update;
