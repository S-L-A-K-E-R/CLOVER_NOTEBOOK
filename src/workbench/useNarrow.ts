import { useLayoutEffect, useState } from "react";
import { interfaceScale } from "../ui/scale";

// Matches the 800px breakpoint in the stylesheets, which follows the zoom too.
const isNarrow = () => innerWidth / interfaceScale() <= 800;

export function useNarrow() {
  const [narrow, setNarrow] = useState(isNarrow);
  useLayoutEffect(() => {
    const update = () => setNarrow(isNarrow());
    // The saved zoom is applied after the first render.
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return narrow;
}
