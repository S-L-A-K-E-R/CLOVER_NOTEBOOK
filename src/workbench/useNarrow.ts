import { useEffect, useState } from "react";

const isNarrow = () => innerWidth <= 800;

export function useNarrow() {
  const [narrow, setNarrow] = useState(isNarrow);
  useEffect(() => {
    const resize = () => setNarrow(isNarrow());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return narrow;
}
