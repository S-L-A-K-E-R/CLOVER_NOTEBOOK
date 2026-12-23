export type View = Window & typeof globalThis;

/** The window an element is in, which can be one opened by `openChildWindow`. */
export const viewOf = (node: Element) => node.ownerDocument.defaultView!;

// Both functions below open an empty window that React can draw into with a
// portal. It has the page's styles and follows its theme and zoom. All code
// keeps running in the page, so the window closes with it. Browsers only allow
// this during a click or key press.
type ChildWindow = {
  title: string;
  width: number;
  height: number;
  onReady: (view: View) => void;
  onClose: (view: View) => void;
};

// Returns false when the browser blocks the window.
export function openChildWindow(
  options: ChildWindow & { position?: { left: number; top: number } },
) {
  const { width, height, position } = options;
  const features = Object.entries({ width, height, ...position })
    .map(([name, pixels]) => `,${name}=${Math.round(pixels)}`)
    .join("");
  const view = window.open("", "_blank", "popup" + features) as View | null;
  if (!view) return false;

  // Writing the page, instead of using the empty one, turns on standards mode
  // and stops browsers that would replace the empty one a moment later.
  const page = view.document;
  page.open();
  page.write(
    '<!doctype html><html lang="en"><head><meta charset="UTF-8"></head><body style="margin:0"><div id="root"></div></body></html>',
  );
  page.close();
  prepare(view, options);
  return true;
}

// Browsers can only keep a "picture-in-picture" window above all others, and a
// normal window cannot turn into one.
type PictureInPicture = {
  requestWindow: (size: { width: number; height: number }) => Promise<View>;
};
const pictureInPicture = () =>
  (window as { documentPictureInPicture?: PictureInPicture })
    .documentPictureInPicture;
export const canStayOnTop = () => !!pictureInPicture();

// A click in another window does not count, even in one that this page opened.
// The answer is then "needs-click".
export async function openWindowOnTop(
  options: ChildWindow,
): Promise<"opened" | "needs-click" | "failed"> {
  const { width, height } = options;
  try {
    const view = await pictureInPicture()!.requestWindow({
      width: Math.round(width),
      height: Math.round(height),
    });
    const root = view.document.createElement("div");
    root.id = "root";
    view.document.body.style.margin = "0";
    view.document.body.append(root);
    prepare(view, options);
    return "opened";
  } catch (problem) {
    return (problem as Error).name === "NotAllowedError"
      ? "needs-click"
      : "failed";
  }
}

function prepare(view: View, { title, onReady, onClose }: ChildWindow) {
  const page = view.document;
  page.title = title;
  const root = document.documentElement;
  const followRoot = () => {
    for (const { name, value } of root.attributes)
      page.documentElement.setAttribute(name, value);
    for (const name of page.documentElement.getAttributeNames())
      if (!root.hasAttribute(name)) page.documentElement.removeAttribute(name);
  };
  followRoot();
  // Until the styles arrive, only the background shows.
  page.body.style.background = "var(--bg)";
  const observer = new MutationObserver(followRoot);
  observer.observe(root, { attributes: true });

  const icon = document.querySelector<HTMLLinkElement>(
    'link[rel="icon"][type="image/svg+xml"]',
  );
  if (icon) {
    const copy = page.importNode(icon);
    copy.href = icon.href;
    page.head.append(copy);
  }
  const loading: Promise<unknown>[] = [];
  for (const style of document.querySelectorAll<
    HTMLStyleElement | HTMLLinkElement
  >('style, link[rel="stylesheet"]')) {
    const copy = page.importNode(style, true);
    if ("href" in style) {
      (copy as HTMLLinkElement).href = style.href;
      loading.push(
        new Promise((resolve) => {
          copy.onload = copy.onerror = resolve;
        }),
      );
    }
    page.head.append(copy);
  }

  let open = true;
  const closeWithPage = () => view.close();
  window.addEventListener("pagehide", closeWithPage);
  // Also when the user reloads it, which would otherwise open Clover twice.
  view.addEventListener("pagehide", () => {
    if (!open) return;
    open = false;
    observer.disconnect();
    window.removeEventListener("pagehide", closeWithPage);
    onClose(view);
    view.close();
  });
  void Promise.all(loading).then(() => {
    if (open) onReady(view);
  });
}
