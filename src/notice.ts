// A short message at the bottom right. Something that worked gets a check, an
// "error" went wrong, and a "hint" says what to do first or that nothing changed.
export type NoticeKind = "done" | "hint" | "error";
export type Notify = (text: string, kind?: NoticeKind) => void;
