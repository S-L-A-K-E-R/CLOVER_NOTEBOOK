import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { rollDown, rollUp } from "./motion";

type Props = { open: boolean; className?: string; children: ReactNode };

// A section that its heading opens and closes. The content is only mounted
// while open. It moves when toggled, and not when the panel around it appears
// or goes away.
export function Fold({ open, className, children }: Props) {
  const wanted = useRef(open);
  wanted.current = open;
  const settled = useRef(false);
  useLayoutEffect(() => {
    settled.current = true;
  }, []);
  return open ? (
    <Content className={className} settled={settled} wanted={wanted}>
      {children}
    </Content>
  ) : null;
}

function Content({
  className,
  settled,
  wanted,
  children,
}: Omit<Props, "open"> & {
  settled: RefObject<boolean>;
  wanted: RefObject<boolean>;
}) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = content.current!;
    if (settled.current) rollDown(node);
    return () => {
      if (!wanted.current) rollUp(node);
    };
  }, []);
  return (
    <div ref={content} className={className}>
      {children}
    </div>
  );
}
