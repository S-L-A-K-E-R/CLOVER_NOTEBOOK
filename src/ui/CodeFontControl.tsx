import { useId, useLayoutEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  codeFontIds,
  codeFonts,
  fontFamily,
  type CodeFont,
} from "../codeFonts";
import { Fold } from "./Fold";
import "./codeFonts.css";
import { t } from "../i18n/translate";

// Everything that shows code reads its font from the root element.
export function useCodeFont(font: CodeFont) {
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    style.setProperty("--mono", fontFamily(font));
    style.setProperty("--character-width", String(codeFonts[font].width));
  }, [font]);
}

// Browsers download a font when it is first shown, so the samples only appear
// once someone asks for them.
export function CodeFontControl({
  font,
  change,
}: {
  font: CodeFont;
  change: (font: CodeFont) => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="code-font">
      <div className="pref">
        <span id={id + "-title"}>{t("Code font")}</span>
        <button
          id={id + "-current"}
          aria-labelledby={`${id}-title ${id}-current`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span style={{ fontFamily: fontFamily(font) }}>
            {codeFonts[font].name}
          </span>
          <ChevronDown />
        </button>
      </div>
      <Fold open={open}>
        <div className="font-cards" role="group" aria-label={t("Code font")}>
          {codeFontIds.map((id) => (
            <button
              key={id}
              aria-label={codeFonts[id].name}
              aria-pressed={font === id}
              onClick={() => change(id)}
            >
              <span>
                {codeFonts[id].name}
                {codeFonts[id].ligatures && <small>{t("Ligatures")}</small>}
              </span>
              <code style={{ fontFamily: fontFamily(id) }}>
                {t("if (p->id != 0)\n  n += 0x1Fl;")}
              </code>
            </button>
          ))}
        </div>
      </Fold>
    </div>
  );
}
