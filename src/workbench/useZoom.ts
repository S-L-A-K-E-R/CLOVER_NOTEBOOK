import { useLayoutEffect } from "react";
import { defaultZoom } from "../zoom";

// src/ui/scale.css multiplies the automatic size of the interface by --zoom.
export function useZoom(zoom: number) {
  useLayoutEffect(() => {
    document.documentElement.style.setProperty(
      "--zoom",
      String(zoom / defaultZoom),
    );
    // Editors and useNarrow measure the page again on this event.
    window.dispatchEvent(new Event("resize"));
  }, [zoom]);
}
