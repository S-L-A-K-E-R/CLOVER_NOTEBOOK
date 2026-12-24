import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { looksLikeCpp } from "../language";
import type { Doc } from "../model";
import { t } from "../i18n/translate";
import { basename } from "../paths";
import { IconButton } from "../ui/common";
import "./languageOffer.css";

// Files that stay in C although they look like C++, until the page is reloaded.
const declined = new Set<string>();

// Above a .c file with C++ in it. A .c file is always compiled as C, so its
// errors alone don't say what is wrong.
export function LanguageOffer({
  file,
  newName,
  rename,
}: {
  file: Doc;
  newName: string;
  rename: () => void;
}) {
  const [offered, offer] = useState(
    () => !declined.has(file.id) && looksLikeCpp(file.source),
  );
  // Reads the file once the typing pauses, not with every key.
  useEffect(() => {
    const timer = setTimeout(
      () => offer(!declined.has(file.id) && looksLikeCpp(file.source)),
      500,
    );
    return () => clearTimeout(timer);
  }, [file.id, file.source]);
  if (!offered) return null;
  return (
    <div
      className="language-offer"
      role="group"
      aria-label={t("Language||programming")}
    >
      <span role="status">
        {t("This looks like C++, but the name makes it C.")}
      </span>
      <button className="primary" onClick={rename}>
        {t("Rename to {name}", { name: basename(newName) })}
      </button>
      <IconButton
        label={t("Keep it in C")}
        onClick={() => {
          declined.add(file.id);
          offer(false);
        }}
      >
        <X />
      </IconButton>
    </div>
  );
}
