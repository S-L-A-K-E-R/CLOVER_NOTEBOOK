import { useLayoutEffect, useState, type RefObject } from "react";
import { isReversed } from "../../ui/direction";
import { interfaceScale } from "../../ui/scale";
import { around, placeCard, type Box } from "./place";
import type { TourStep } from "./steps";

const padding = 4;
const gap = 14;

const visible = (selectors: string[]) => {
  for (const selector of selectors)
    for (const node of document.querySelectorAll<HTMLElement>(selector))
      // What is closing is a copy that will be gone in a moment.
      if (node.getClientRects().length && !node.closest(".leaving"))
        return node;
};

/**
 * Follows what a step shows, and where its card goes. Panels slide in, windows
 * change size and pages scroll, so it looks again with every frame. It renders
 * only when something moved.
 */
export function useSpotlight(
  step: TourStep,
  card: RefObject<HTMLElement | null>,
) {
  const [spotlight, setSpotlight] = useState<{
    boxes: Box[];
    left: number;
    top: number;
  }>();
  useLayoutEffect(() => {
    let frame = 0;
    let last = "";
    let scrolled = false;
    function look() {
      frame = requestAnimationFrame(look);
      const scale = interfaceScale();
      const nodes = step.show.flatMap((choices) => visible(choices) ?? []);
      if (!scrolled) {
        scrolled = true;
        for (const node of nodes)
          node.scrollIntoView({
            block: "nearest",
            inline: "nearest",
            behavior: "instant",
          });
      }
      const page = { width: innerWidth, height: innerHeight };
      const boxes = nodes.map((node) => {
        const box = node.getBoundingClientRect();
        const left = Math.max(2, box.left - padding * scale);
        const top = Math.max(2, box.top - padding * scale);
        return {
          left,
          top,
          width: Math.min(page.width - 2, box.right + padding * scale) - left,
          height: Math.min(page.height - 2, box.bottom + padding * scale) - top,
        };
      });
      const { offsetWidth: width, offsetHeight: height } = card.current!;
      const next = {
        boxes,
        ...placeCard(around(boxes), { width, height }, page, {
          gap: gap * scale,
          beside: step.beside,
          reversed: isReversed(),
        }),
      };
      const key = JSON.stringify(next);
      if (key !== last) setSpotlight(next);
      last = key;
    }
    look();
    return () => cancelAnimationFrame(frame);
  }, [step]);
  return spotlight;
}
