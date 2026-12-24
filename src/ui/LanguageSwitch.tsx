import { languageNames, type Language } from "../language";
import { t } from "../i18n/translate.ts";
import "./languageSwitch.css";

const languages = Object.keys(languageNames) as Language[];

/** Chooses the language of a notebook, whose file name doesn't tell it. */
export function LanguageSwitch({
  value,
  change,
  disabled,
  label = t("Language of the notebook"),
}: {
  value: Language;
  change: (language: Language) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <div className="language-switch" role="group" aria-label={label}>
      {languages.map((language) => (
        <button
          key={language}
          type="button"
          aria-pressed={language === value}
          disabled={disabled}
          onClick={() => language !== value && change(language)}
        >
          {languageNames[language]}
        </button>
      ))}
    </div>
  );
}
