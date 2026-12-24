import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { pictureUrl, type Picture, type Sound } from "../media";
import { download, IconButton } from "./common";
import "./media.css";
import { t } from "../i18n/translate";

const fileName = (title: string, fallback: string, extension: string) =>
  (title.replace(/[^\p{L}\p{N} _-]+/gu, " ").trim() || fallback) + extension;

export function Pictures({ pictures }: { pictures: Picture[] }) {
  return (
    <div className="media">
      {pictures.map((picture, i) => {
        const { title, width, height } = picture;
        return (
          <figure key={i}>
            <figcaption>
              <span>{title || t("Picture")}</span>
              <small>
                {width} × {height}
              </small>
              <IconButton
                label={
                  title
                    ? t("Download {name}", { name: title })
                    : t("Download picture")
                }
                textLabel="PNG"
                onClick={async () => {
                  const image = await fetch(pictureUrl(picture));
                  download(
                    fileName(title, "picture", ".png"),
                    await image.blob(),
                  );
                }}
              >
                <Download />
              </IconButton>
            </figcaption>
            <img
              src={pictureUrl(picture)}
              alt={title || t("Picture shown by the program")}
              width={width}
              height={height}
              // Enlarged pixel art and masks stay sharp.
              className={width < 128 && height < 128 ? "small" : ""}
            />
          </figure>
        );
      })}
    </div>
  );
}

// A sound starts by itself once, when it arrives and nothing else plays.
// Reopening its panel must stay silent.
const heard = new WeakSet<Sound>();
let playing: HTMLAudioElement | undefined;

function Player({ sound }: { sound: Sound }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const created = URL.createObjectURL(
      new Blob([Uint8Array.from(sound.wav)], { type: "audio/wav" }),
    );
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [sound]);
  useEffect(() => {
    if (!url || heard.has(sound)) return;
    heard.add(sound);
    // The browser can refuse to start a sound. The controls still work.
    if (!playing?.isConnected || playing.paused)
      audio.current!.play().catch(() => {});
  }, [url, sound]);
  const { title, wav } = sound;
  return (
    <figure>
      <figcaption>
        <span>{title || t("Sound")}</span>
        <IconButton
          label={
            title ? t("Download {name}", { name: title }) : t("Download sound")
          }
          textLabel="WAV"
          onClick={() => download(fileName(title, "sound", ".wav"), wav)}
        >
          <Download />
        </IconButton>
      </figcaption>
      <audio
        ref={audio}
        controls
        src={url}
        aria-label={title || t("Sound made by the program")}
        onPlay={(e) => {
          playing = e.currentTarget;
        }}
      />
    </figure>
  );
}
export function Sounds({ sounds }: { sounds: Sound[] }) {
  return (
    <div className="media">
      {sounds.map((sound, i) => (
        <Player key={i} sound={sound} />
      ))}
    </div>
  );
}
