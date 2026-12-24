import { Banner } from "../Banner";
import type { Update } from "../updates";

const update: Update = {
  title: "Your saved work is safer",
  text: "Clover Notebook now asks your browser never to delete your work, and warns you when there is no room left to save.",
  details: [
    <>
      Firefox shows this question once you change something. Choose <b>Allow</b>
      . Other browsers decide by themselves.
    </>,
    <>
      When storage is full, your last save stays. The downloaded compiler makes
      way for your newest work.
    </>,
    <>
      Click <b>Saved locally</b> above the editor to see whether your work is
      protected.
    </>,
  ],
  Banner: () => (
    <Banner tone="accent">
      <path
        className="surface"
        d="M160 6L192 16V38C192 56 178 67 160 74C142 67 128 56 128 38V16Z"
      />
      <path className="stroke" d="M146 39L156 49L175 29" />
      <path className="surface soft" d="M40 30H92V68H40Z" />
      <path className="stroke soft" d="M50 41H82M50 49H74M50 57H78" />
      <path className="surface soft" d="M228 30H280V68H228Z" />
      <path className="stroke soft" d="M238 41H270M238 49H262M238 57H266" />
      <path className="stroke soft" d="M98 49H122M198 49H222" />
    </Banner>
  ),
};
export default update;
