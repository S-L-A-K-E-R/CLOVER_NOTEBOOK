import type { EditorView } from "@codemirror/view";

// The editors on the page, by the id of their file or notebook cell. Those far
// from the visible part of a notebook are only created once they are needed.
export class Editors {
  private views = new Map<string, EditorView>();
  private sleeping = new Map<string, () => void>();

  // Creates the editor if it does not exist yet.
  get(id: string): EditorView | undefined {
    this.sleeping.get(id)?.();
    return this.views.get(id);
  }
  // Only those that exist already.
  created() {
    return [...this.views.values()];
  }
  sleeps(id: string, wake: () => void) {
    this.sleeping.set(id, wake);
  }
  ready(id: string, view: EditorView) {
    this.sleeping.delete(id);
    this.views.set(id, view);
  }
  gone(id: string) {
    this.sleeping.delete(id);
    this.views.delete(id);
  }
}
