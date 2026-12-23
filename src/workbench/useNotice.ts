import { useRef, useState } from "react";
import type { NoticeKind, Notify } from "../notice";

const duration = 3600;

export function useNotice() {
  const [notice, setNotice] = useState<{ text: string; kind: NoticeKind }>();
  const timer = useRef(0);
  const dismissNotice = () => setNotice(undefined);
  const notify: Notify = (text, kind = "done") => {
    clearTimeout(timer.current);
    setNotice({ text, kind });
    timer.current = window.setTimeout(dismissNotice, duration);
  };
  return { notice, notify, dismissNotice };
}
