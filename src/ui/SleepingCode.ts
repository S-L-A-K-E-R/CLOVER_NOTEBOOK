import { cpp } from "@codemirror/lang-cpp";
import { EditorState } from "@codemirror/state";
import type { Settings } from "../model";
import "./sleepingCode.css";

const shown = new WeakMap<Element, SleepingCode>();

// The code of a notebook cell before its editor exists: plain text of the same
// size. Creating an editor takes much longer, and a long notebook has hundreds.
export class SleepingCode {
  private parent: HTMLElement;
  private element = document.createElement("pre");
  private numbers = document.createElement("span");
  private code = document.createElement("code");
  private settings!: Settings;
  private read?: EditorState;

  constructor(parent: HTMLElement, text: string, settings: Settings) {
    this.parent = parent;
    this.element.className = "sleeping-code";
    this.numbers.ariaHidden = "true";
    this.element.append(this.numbers, this.code);
    this.update(text, settings);
    parent.append(this.element);
    shown.set(parent, this);
  }
  static in(parent: Element) {
    return shown.get(parent);
  }
  update(text: string, settings: Settings) {
    const { indent, wrap } = settings;
    this.settings = settings;
    this.read = undefined;
    const count = text.split("\n").length;
    this.numbers.textContent = Array.from(
      { length: count },
      (_, i) => i + 1,
    ).join("\n");
    this.code.textContent = text;
    this.element.style.setProperty("--lines", String(count));
    this.element.style.tabSize = String(indent);
    this.element.classList.toggle("wrapped", wrap);
  }
  // Its words and their colors, for the minimap.
  get state() {
    return (this.read ??= EditorState.create({
      doc: this.code.textContent,
      extensions: [cpp(), EditorState.tabSize.of(this.settings.indent)],
    }));
  }
  remove() {
    this.element.remove();
    shown.delete(this.parent);
  }
}
