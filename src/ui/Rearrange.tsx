import { Component, createRef, type ReactNode } from "react";
import {
  fadeIn,
  fadeRemoved,
  glide,
  motionAllowed,
  resizeFrom,
  stopGliding,
} from "./motion";

// These are classes because only getSnapshotBeforeUpdate can measure the page
// right before React changes it. A stored measurement would be out of date
// after typing, scrolling or resizing.

type Box = { left: number; top: number; width: number; height: number };
type Places = Map<string, { node: HTMLElement; box: Box }>;

// Moves the items of a list from their old places to their new ones when
// `order` changes. Mark each item with a unique data-item.
export class Rearrange extends Component<{
  order: string;
  className?: string;
  children: ReactNode;
}> {
  container = createRef<HTMLDivElement>();

  // Measured from the container, so its scroll position does not matter.
  places(): Places {
    const container = this.container.current!;
    const origin = container.getBoundingClientRect();
    const places: Places = new Map();
    for (const node of container.querySelectorAll<HTMLElement>(
      ":scope > [data-item]:not(.leaving)",
    )) {
      const { left, top, width, height } = node.getBoundingClientRect();
      if (!width && !height) continue;
      places.set(node.dataset.item!, {
        node,
        box: {
          left: left - origin.left + container.scrollLeft,
          top: top - origin.top + container.scrollTop,
          width,
          height,
        },
      });
    }
    return places;
  }

  getSnapshotBeforeUpdate(previous: { order: string }) {
    return previous.order !== this.props.order && motionAllowed()
      ? this.places()
      : null;
  }

  componentDidUpdate(_: unknown, __: unknown, before: Places | null) {
    const container = this.container.current!;
    if (!before) return;
    // The old places include any movement in progress. The new ones must not.
    for (const { node } of before.values()) stopGliding(node);
    const after = this.places();
    // Hidden lists, for example in focus view, have nothing to show.
    if (!after.size && !container.getClientRects().length) return;
    const origin = container.getBoundingClientRect();
    const inView = (box: Box) => {
      const left = origin.left - container.scrollLeft + box.left;
      const top = origin.top - container.scrollTop + box.top;
      return (
        top < innerHeight &&
        top + box.height > 0 &&
        left < innerWidth &&
        left + box.width > 0
      );
    };
    for (const [id, { node, box }] of after) {
      const old = before.get(id)?.box;
      if (!old) {
        // Back while its copy still fades: continue from there, shown once.
        const copy = container.querySelector(
          `:scope > .leaving[data-item="${CSS.escape(id)}"]`,
        );
        const opacity = copy ? getComputedStyle(copy).opacity : "0";
        copy?.remove();
        if (inView(box)) fadeIn(node, opacity);
        continue;
      }
      const x = old.left - box.left;
      const y = old.top - box.top;
      if (
        (Math.abs(x) >= 1 || Math.abs(y) >= 1) &&
        (inView(old) || inView(box))
      )
        glide(node, x, y);
    }
    for (const [id, { node, box }] of before)
      if (!after.has(id) && !node.isConnected && inView(box))
        fadeRemoved(node, container, box);
  }

  render() {
    return (
      <div ref={this.container} className={this.props.className}>
        {this.props.children}
      </div>
    );
  }
}

// The body of a dialog. When `page` changes, the dialog around it grows or
// shrinks instead of jumping.
export class SmoothHeight extends Component<{
  page?: number | string;
  className?: string;
  children: ReactNode;
}> {
  frame = createRef<HTMLDivElement>();
  dialog = () => this.frame.current!.closest("dialog")!;

  getSnapshotBeforeUpdate(previous: { page?: number | string }) {
    return previous.page !== this.props.page && motionAllowed()
      ? this.dialog().offsetHeight
      : null;
  }

  componentDidUpdate(_: unknown, __: unknown, before: number | null) {
    if (before !== null) resizeFrom(this.dialog(), before);
  }

  render() {
    return (
      <div ref={this.frame} className={this.props.className}>
        {this.props.children}
      </div>
    );
  }
}
