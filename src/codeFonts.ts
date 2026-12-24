// The fonts for code, all open source (SIL Open Font License) and part of the
// build. To add one, add its package to package.json, its styles to
// ui/codeFonts.css and its description here.
type Font = {
  name: string;
  // Of a character, for a font size of 1
  width: number;
  // Whether it joins characters such as != into one symbol
  ligatures: boolean;
};
export const codeFonts = {
  "jetbrains-mono": { name: "JetBrains Mono", width: 0.6, ligatures: true },
  "fira-code": { name: "Fira Code", width: 0.6, ligatures: true },
  "cascadia-code": { name: "Cascadia Code", width: 0.586, ligatures: true },
  "maple-mono": { name: "Maple Mono", width: 0.6, ligatures: true },
  "victor-mono": { name: "Victor Mono", width: 0.6, ligatures: true },
  "geist-mono": { name: "Geist Mono", width: 0.6, ligatures: false },
  "ibm-plex-mono": { name: "IBM Plex Mono", width: 0.6, ligatures: false },
  "source-code-pro": { name: "Source Code Pro", width: 0.6, ligatures: false },
  "atkinson-hyperlegible-mono": {
    name: "Atkinson Hyperlegible Mono",
    width: 0.632,
    ligatures: false,
  },
} satisfies Record<string, Font>;

export type CodeFont = keyof typeof codeFonts;
export const codeFontIds = Object.keys(codeFonts) as CodeFont[];
export const defaultCodeFont: CodeFont = "jetbrains-mono";

// JetBrains Mono fills in while another font loads, or if it can't.
export const fontFamily = (id: CodeFont) =>
  `"${codeFonts[id].name}", "JetBrains Mono", Consolas, monospace`;

// Saved settings can come from another version, so only accept known values.
export const restoreCodeFont = (saved: unknown): CodeFont =>
  codeFontIds.find((id) => id === saved) ?? defaultCodeFont;
