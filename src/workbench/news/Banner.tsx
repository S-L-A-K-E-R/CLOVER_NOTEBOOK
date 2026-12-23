import type { CSSProperties, ReactNode } from "react";
import "./banner.css";

// Colors of the theme that a banner can be drawn in.
type Tone =
  | "accent"
  | "brand-heart"
  | "fn"
  | "keyword"
  | "meta"
  | "number"
  | "string"
  | "type"
  | "warn"
  | "doc-comment";

// The frame of every banner: 320 × 80 units, drawn in one color of the theme so
// that it fits all of them. Draw with currentColor for that color, and with the
// classes in banner.css. A banner is decoration, its title stands beside it.
export function Banner({
  tone,
  children,
}: {
  tone: Tone;
  children: ReactNode;
}) {
  return (
    <svg
      className="news-banner"
      viewBox="0 0 320 80"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      style={{ "--tone": `var(--${tone})` } as CSSProperties}
    >
      {children}
    </svg>
  );
}

// Many fine lines, like the waves of the brand. `line` returns the path of each,
// for a position that goes from 0 to 1.
export function Lines({
  count,
  line,
}: {
  count: number;
  line: (position: number) => string;
}) {
  const paths = Array.from({ length: count }, (_, i) => line(i / (count - 1)));
  return <path className="lines" d={paths.join("")} />;
}
