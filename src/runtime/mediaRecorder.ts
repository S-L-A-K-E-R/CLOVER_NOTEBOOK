// Reads pictures and sounds from a program's memory for picture.h and sound.h.
import { mediaLimits, type Picture, type Sound } from "../media.ts";
import { encodePng, encodeWav, toBase64 } from "./encodeMedia.ts";
import { t } from "../i18n/translate.ts";

export function mediaRecorder(memory: () => ArrayBuffer) {
  let pictures = 0,
    pictureBytes = 0,
    sounds = 0,
    soundBytes = 0;
  const check = (address: number, bytes: number, what: string) => {
    if (!address || address + bytes > memory().byteLength)
      throw Error(
        t(
          "{what} does not point to enough data. Check the pointer and the sizes.",
          { what },
        ),
      );
  };
  return {
    // Each cell of a notebook has its own pictures and sounds.
    nextCell() {
      pictures = sounds = 0;
    },
    picture(
      title: string,
      address: number,
      width: number,
      height: number,
      channels: number,
    ): Picture {
      const { side } = mediaLimits;
      if (width < 1 || height < 1 || width > side || height > side)
        throw Error(
          t("show_picture needs a size from 1 to {side} pixels.", { side }),
        );
      if (channels < 1 || channels > 4)
        throw Error(t("show_picture needs 1, 2, 3 or 4 channels."));
      const bytes = width * height * channels;
      check(address, bytes, "show_picture");
      if (++pictures > mediaLimits.pictures)
        throw Error(
          t(
            "A cell or program can show up to {pictures} pictures. Use raylib or SDL for animations.",
            { pictures: mediaLimits.pictures },
          ),
        );
      const png = encodePng(
        new Uint8Array(memory(), address, bytes),
        width,
        height,
        channels,
      );
      if ((pictureBytes += png.length) > mediaLimits.pictureBytes)
        throw Error(t("The pictures of one run can take up to 32 MiB."));
      return { title, width, height, png: toBase64(png) };
    },
    sound(
      title: string,
      address: number,
      frames: number,
      channels: number,
      rate: number,
    ): Sound {
      if (channels < 1 || channels > 2)
        throw Error(t("play_sound needs 1 or 2 channels."));
      if (rate < 3000 || rate > 192_000)
        throw Error(t("play_sound needs a rate from 3,000 to 192,000."));
      if (frames < 1) throw Error(t("play_sound needs at least one frame."));
      const samples = frames * channels;
      check(address, samples * 4, "play_sound");
      if (address % 4)
        throw Error(t("play_sound needs a pointer to float samples."));
      if (++sounds > mediaLimits.sounds)
        throw Error(
          t("A cell or program can add up to {sounds} sounds.", {
            sounds: mediaLimits.sounds,
          }),
        );
      if ((soundBytes += samples * 2) > mediaLimits.soundBytes)
        throw Error(t("The sounds of one run can take up to 64 MiB."));
      const wav = encodeWav(
        new Float32Array(memory(), address, samples),
        channels,
        rate,
      );
      return { title, seconds: frames / rate, wav };
    },
  };
}
