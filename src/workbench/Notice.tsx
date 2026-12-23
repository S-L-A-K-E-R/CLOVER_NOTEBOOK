import type { Ref } from "react";
import { Check, CircleX, Info } from "lucide-react";
import type { useNotice } from "./useNotice";

const icons = { done: Check, hint: Info, error: CircleX };

export function Notice({
  notice: { text, kind },
  dismiss,
  ref,
}: {
  notice: NonNullable<ReturnType<typeof useNotice>["notice"]>;
  dismiss: () => void;
  ref: Ref<HTMLDivElement>;
}) {
  const Icon = icons[kind];
  return (
    <div
      role="status"
      className="toast"
      data-kind={kind}
      ref={ref}
      onClick={dismiss}
    >
      <Icon />
      {text}
    </div>
  );
}
