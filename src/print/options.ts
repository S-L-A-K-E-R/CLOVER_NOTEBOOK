// The choices of the print window. Clover remembers them with the settings.

export const formats = ["pdf", "web", "image"] as const;
export const designs = ["clover", "simple", "window", "listing"] as const;
export const colorings = ["light", "dark", "mono"] as const;
export const papers = ["a4", "letter"] as const;
export const textSizes = { min: 6, max: 14, step: 0.5 };

export type PrintOptions = {
  format: (typeof formats)[number];
  design: (typeof designs)[number];
  colors: (typeof colorings)[number];
  paper: (typeof papers)[number];
  landscape: boolean;
  // In points, as in a word processor.
  textSize: number;
  border: boolean;
  lineNumbers: boolean;
  fileNames: boolean;
  // The project and the date at the top of each page.
  header: boolean;
  pageNumbers: boolean;
  titlePage: boolean;
  contents: boolean;
  newPages: boolean;
  // Printed on the title page.
  author: string;
};
export const defaultPrintOptions: PrintOptions = {
  format: "pdf",
  design: "clover",
  colors: "light",
  paper: "a4",
  landscape: false,
  textSize: 9,
  border: true,
  lineNumbers: true,
  fileNames: true,
  header: true,
  pageNumbers: true,
  titlePage: false,
  contents: true,
  newPages: true,
  author: "",
};

const choices = {
  format: formats,
  design: designs,
  colors: colorings,
  paper: papers,
} as const;

// Saved settings can come from another version, so only accept known values.
export function restorePrintOptions(saved: unknown): PrintOptions {
  const found = (saved ?? {}) as Record<string, unknown>;
  const { min, max, step } = textSizes;
  return Object.fromEntries(
    Object.entries(defaultPrintOptions).map(([key, standard]) => {
      const value = found[key];
      const known =
        key in choices
          ? (choices[key as keyof typeof choices] as readonly unknown[])
          : undefined;
      const valid = known
        ? known.includes(value)
        : typeof value === typeof standard &&
          (typeof value !== "number" ||
            (value >= min && value <= max && value % step === 0));
      return [key, valid ? value : standard];
    }),
  ) as PrintOptions;
}
