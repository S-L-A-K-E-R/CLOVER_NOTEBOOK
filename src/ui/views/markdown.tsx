import { lazy, Suspense } from "react";
import { isMarkdown } from "../../workspace";
import type { FileViewProps, FileViewType } from "../fileViews";

// Loaded on first use: the emoji and the code colors are large.
const MarkdownPreview = lazy(() => import("../MarkdownPreview"));

const view: FileViewType = {
  label: "Preview",
  opens: isMarkdown,
  View: (props: FileViewProps) => (
    <Suspense fallback={<div className="file-view" aria-busy="true" />}>
      <MarkdownPreview {...props} />
    </Suspense>
  ),
};
export default view;
