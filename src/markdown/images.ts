import { fileBytes } from "../contents.ts";
import type { Doc } from "../model.ts";

const imageTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  ico: "image/x-icon",
  svg: "image/svg+xml",
};

// Addresses of workspace images, valid until release.
export function workspaceImages(files: Doc[]) {
  const urls = new Map<string, string>();
  return {
    find(path: string) {
      const known = urls.get(path);
      if (known) return known;
      const file = files.find((doc) => doc.name === path);
      const type = imageTypes[path.split(".").at(-1)!.toLowerCase()];
      if (!file || !type) return;
      const bytes = Uint8Array.from(fileBytes(file));
      const url = URL.createObjectURL(new Blob([bytes], { type }));
      urls.set(path, url);
      return url;
    },
    release: () => urls.forEach((url) => URL.revokeObjectURL(url)),
  };
}
