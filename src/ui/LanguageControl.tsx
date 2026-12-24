import { Languages } from "lucide-react";
import {
  languageIds,
  languages,
  resolveLanguage,
  restoreLanguage,
  type LanguageSetting,
} from "../i18n/languages";
import { currentLanguage, t } from "../i18n/translate";

type Props = {
  language: LanguageSetting;
  change: (language: LanguageSetting) => void;
};

/** Each language has its own name here, so that everyone finds theirs. */
export function LanguageSelect({ language, change }: Props) {
  return (
    <select
      className="language-select"
      aria-label={t("Language")}
      value={language}
      onChange={(e) => change(restoreLanguage(e.target.value))}
    >
      <option value="auto">
        {t("Automatic ({language})", {
          language: languages[resolveLanguage("auto")].name,
        })}
      </option>
      {languageIds.map((id) => (
        <option key={id} value={id} lang={languages[id].tag}>
          {languages[id].name}
        </option>
      ))}
    </select>
  );
}

/** The row in Settings. */
export function LanguageControl(props: Props) {
  return (
    <div className="pref">
      <span>
        <span>
          <Languages className="language-icon" aria-hidden />
          {t("Language")}
          {/* For someone who ended up in a language they can't read. */}
          {currentLanguage() !== "en" && <span lang="en"> · Language</span>}
        </span>
        <small>
          {t(
            "For the menus and messages of Clover Notebook. Your code stays as it is.",
          )}
        </small>
      </span>
      <LanguageSelect {...props} />
    </div>
  );
}
