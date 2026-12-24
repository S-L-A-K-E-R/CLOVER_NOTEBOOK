import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Download, ImageOff, Maximize, ZoomIn, ZoomOut } from "lucide-react";
import { fileBytes } from "../../contents";
import { imageType, isPixmap, readPixmap, type Pixels } from "../../images";
import type { Doc } from "../../model";
import { basename } from "../../paths";
import { err } from "../../runtime/protocol";
import { IconButton } from "../common";
import { fileSize, type FileViewProps, type FileViewType } from "../fileViews";
import "./image.css";
import { msg, t } from "../../i18n/translate";

type Size = { width: number; height: number };
type PictureProps = {
  name: string;
  className: string;
  style: React.CSSProperties;
};

const zoomSteps = [
  0.05, 0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32,
];
// Leave room for rounding, so that a step always changes the size.
const larger = (scale: number) => zoomSteps.find((s) => s > scale * 1.01);
const smaller = (scale: number) => zoomSteps.findLast((s) => s < scale * 0.99);

function Canvas({
  pixels,
  name,
  picture,
  ...rest
}: PictureProps & {
  pixels: Pixels;
  picture: RefObject<HTMLCanvasElement | null>;
}) {
  useLayoutEffect(() => {
    picture.current
      ?.getContext("2d")
      ?.putImageData(new ImageData(pixels.data, pixels.width), 0, 0);
  }, [pixels]);
  return (
    <canvas
      ref={picture}
      role="img"
      aria-label={name}
      width={pixels.width}
      height={pixels.height}
      {...rest}
    />
  );
}

// The picture at a chosen scale, or as large as fits without enlarging it.
function Viewer({
  file,
  size,
  bytes,
  tools,
  download,
  picture,
  render,
}: Pick<FileViewProps, "file" | "tools" | "download"> & {
  size?: Size;
  bytes: number;
  picture: RefObject<HTMLElement | null>;
  render: (props: PictureProps) => ReactNode;
}) {
  const [scale, setScale] = useState<number | "fit">("fit");
  // The scale on screen, which follows the window while the picture is fitted.
  const [shown, setShown] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const center = useRef([0.5, 0.5]);

  useLayoutEffect(() => {
    const element = picture.current;
    if (!element || !size) return;
    const measure = () =>
      setShown(element.getBoundingClientRect().width / size.width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [size?.width, size?.height]);

  // Zoom around the middle of what is visible.
  function zoomTo(next: number | "fit") {
    const area = box.current!;
    center.current = [
      (area.scrollLeft + area.clientWidth / 2) / area.scrollWidth,
      (area.scrollTop + area.clientHeight / 2) / area.scrollHeight,
    ];
    setScale(next);
  }
  useLayoutEffect(() => {
    const area = box.current!;
    const [x, y] = center.current;
    area.scrollLeft = x * area.scrollWidth - area.clientWidth / 2;
    area.scrollTop = y * area.scrollHeight - area.clientHeight / 2;
  }, [scale]);

  const up = larger(shown),
    down = smaller(shown),
    percent = `${Math.round(shown * 100)}%`;
  return (
    <>
      {tools &&
        createPortal(
          <>
            <span className="image-size">
              {size && `${size.width} × ${size.height} · `}
              {fileSize(bytes)}
            </span>
            <IconButton
              label={t("Zoom out")}
              disabled={!size || !down}
              onClick={() => down && zoomTo(down)}
            >
              <ZoomOut />
            </IconButton>
            <button
              className="image-scale"
              aria-label={t("{percent}, show actual size", { percent })}
              title={t("Show actual size")}
              disabled={!size}
              onClick={() => zoomTo(1)}
            >
              {percent}
            </button>
            <IconButton
              label={t("Zoom in")}
              disabled={!size || !up}
              onClick={() => up && zoomTo(up)}
            >
              <ZoomIn />
            </IconButton>
            <IconButton
              label={t("Fit to window")}
              textLabel={t("Fit")}
              aria-pressed={scale === "fit"}
              disabled={!size}
              onClick={() => zoomTo("fit")}
            >
              <Maximize />
            </IconButton>
            <IconButton label={t("Download")} onClick={download}>
              <Download />
            </IconButton>
          </>,
          tools,
        )}
      <section
        ref={box}
        className="image-view"
        aria-label={file.name}
        tabIndex={0}
      >
        {render({
          name: basename(file.name),
          className: [
            "picture",
            scale === "fit" && "fitted",
            // Show exact pixels once they are large enough to look at.
            shown >= 2 && "enlarged",
          ]
            .filter(Boolean)
            .join(" "),
          style: scale === "fit" || !size ? {} : { width: size.width * scale },
        })}
      </section>
    </>
  );
}

function Unreadable({
  file,
  reason,
  download,
}: {
  file: Doc;
  reason: string;
  download: () => void;
}) {
  return (
    <section className="file-view" aria-label={file.name}>
      <ImageOff />
      <h2>{t("Clover can’t show this image")}</h2>
      <p role="alert">{reason}</p>
      <button className="primary" onClick={download}>
        <Download />
        {t("Download")}
      </button>
    </section>
  );
}

function PixmapImage(props: FileViewProps) {
  const { file } = props;
  const picture = useRef<HTMLCanvasElement>(null);
  const { bytes, pixels, problem } = useMemo(() => {
    const data = fileBytes(file);
    try {
      return { bytes: data.length, pixels: readPixmap(data) };
    } catch (error) {
      return { bytes: data.length, problem: err(error) };
    }
  }, [file.source, file.bytes]);
  if (!pixels) return <Unreadable {...props} reason={problem} />;
  return (
    <Viewer
      {...props}
      size={pixels}
      bytes={bytes}
      picture={picture}
      render={(rest) => <Canvas pixels={pixels} picture={picture} {...rest} />}
    />
  );
}

function BrowserImage(props: FileViewProps) {
  const { file } = props;
  const bytes = file.bytes!;
  const picture = useRef<HTMLImageElement>(null);
  const [url, setUrl] = useState("");
  const [loaded, setLoaded] = useState<Size & { url: string }>();
  const [failed, setFailed] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(
      new Blob([Uint8Array.from(bytes)], { type: imageType(file.name) }),
    );
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [bytes]);
  if (url && failed === url)
    return (
      <Unreadable
        {...props}
        reason={t(
          "The browser could not read it. The file may be damaged, incomplete or in another format than its name says.",
        )}
      />
    );
  return (
    <Viewer
      {...props}
      size={loaded?.url === url ? loaded : undefined}
      bytes={bytes.length}
      picture={picture}
      render={({ name, ...rest }) =>
        url && (
          <img
            ref={picture}
            src={url}
            alt={name}
            draggable={false}
            onLoad={({ currentTarget: image }) =>
              setLoaded({
                url,
                width: image.naturalWidth,
                height: image.naturalHeight,
              })
            }
            onError={() => setFailed(url)}
            {...rest}
          />
        )
      }
    />
  );
}

export default {
  label: msg("Image"),
  // A text file named .png, such as a Git LFS pointer, opens as text.
  opens: (file) =>
    isPixmap(file.name) || (!!file.bytes && !!imageType(file.name)),
  View: (props) =>
    isPixmap(props.file.name) ? (
      <PixmapImage {...props} />
    ) : (
      <BrowserImage {...props} />
    ),
} satisfies FileViewType;
