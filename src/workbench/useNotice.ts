import { useRef, useState } from "react";

const duration = 3600;

export function useNotice() {
  const [notice, setNotice] = useState("");
  const timer = useRef(0);
  function notify(text: string) {
    clearTimeout(timer.current);
    setNotice(text);
    timer.current = window.setTimeout(() => setNotice(""), duration);
  }
  return { notice, notify, dismissNotice: () => setNotice("") };
}
