import { t } from "./i18n/translate.ts";
// Pictures and sounds that a program shows, as ordinary PNG and WAV files.
// runtime/encodeMedia.ts makes them in the program's worker.
export type Picture = {
  title: string;
  width: number;
  height: number;
  // Base64, so a notebook can store it
  png: string;
};
export type Sound = { title: string; seconds: number; wav: Uint8Array };

export const pictureUrl = ({ png }: Picture) => "data:image/png;base64," + png;

export const mediaLimits = {
  // In one cell or program
  pictures: 24,
  sounds: 24,
  // Pixels on one side
  side: 4096,
  // Encoded bytes of all pictures, then of all sounds, in one run
  pictureBytes: 32 * 1024 * 1024,
  soundBytes: 64 * 1024 * 1024,
  // Base64 characters of the pictures in one notebook file. Importing accepts
  // files of up to 4 MiB, so they must not take all of it.
  saved: 2 * 1024 * 1024,
};

export function readPictures(value: unknown): Picture[] {
  const isSide = (n: unknown): n is number =>
    Number.isInteger(n) &&
    (n as number) > 0 &&
    (n as number) <= mediaLimits.side;
  if (!Array.isArray(value) || value.length > mediaLimits.pictures)
    throw Error(t("Invalid picture data."));
  return value.map((item) => {
    if (
      !item ||
      typeof item.title !== "string" ||
      item.title.length > 512 ||
      !isSide(item.width) ||
      !isSide(item.height) ||
      typeof item.png !== "string" ||
      // The start of every PNG file
      !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(item.png)
    )
      throw Error(t("Invalid picture data."));
    const { title, width, height, png } = item;
    return { title, width, height, png };
  });
}
