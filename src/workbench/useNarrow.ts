import { useLayoutEffect, useState } from "react";
import { interfaceScale } from "../ui/scale";

// Matches the 800px breakpoint in the stylesheets, which follows the zoom too.
const isNarrow = () => innerWidth / interfaceScale() <= 800;

// Call after useZoom, so the new zoom is in place when this measures.
export function useNarrow(zoom: number) {
  const [narrow, setNarrow] = useState(isNarrow);
  useLayoutEffect(() => {
    const update = () => setNarrow(isNarrow());
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [zoom]);
  return narrow;
}
