import { useState } from "react";
import { languageNames, type Language } from "../../language";
import type { CppStandard, Settings, Standard } from "../../model";
import {
  strictnessDetails,
  strictnessLevels,
  strictnessNames,
  strictnessOptions,
} from "../../strictness";
import { Modal } from "../../ui/common";
import { LanguageSwitch } from "../../ui/LanguageSwitch";
import { t } from "../../i18n/translate";
import { LuckyClover } from "./LuckyClover";
import { SampleCode } from "./SampleCode";
import { choicesFor, isGnu, isoOf, standardOf, withGnu } from "./standards";
import "./setup.css";

/** Asks which C or C++ someone writes and how strict Clang should be. */
export function SetupDialog({
  settings,
  language: first,
  change,
  close,
}: {
  settings: Settings;
  // Of the file that was just made.
  language: Language;
  change: (patch: Partial<Settings>) => void;
  close: () => void;
}) {
  const [language, setLanguage] = useState(first);
  const [standards, setStandards] = useState({
    c: standardOf(settings, "c"),
    "c++": standardOf(settings, "c++"),
  });
  const [strictness, setStrictness] = useState(settings.strictness);
  const standard = standards[language];
  const choose = (next: typeof standard) =>
    setStandards((old) => ({ ...old, [language]: next }));
  const finish = (choices: Partial<Settings>) => {
    change({ ...choices, setUp: true });
    close();
  };
  return (
    <Modal
      title={t("Make Clover Notebook yours")}
      // Closing it is an answer too. It never asks twice.
      close={() => finish({})}
    >
      <form
        className="setup"
        onSubmit={(event) => {
          event.preventDefault();
          finish({
            standard: standards.c as Standard,
            cppStandard: standards["c++"] as CppStandard,
            strictness,
          });
        }}
      >
        <section>
          <header>
            <h3 id="setup-standard">
              {t("Which {language} do you write?", {
                language: languageNames[language],
              })}
            </h3>
            <LanguageSwitch
              value={language}
              change={setLanguage}
              label={t("Language||programming")}
            />
          </header>
          <div
            className="setup-cards"
            role="radiogroup"
            aria-labelledby="setup-standard"
          >
            {choicesFor(language, standard).map(({ id, year, detail }) => (
              <label key={id}>
                <input
                  type="radio"
                  name="standard"
                  checked={isoOf(standard) === id}
                  onChange={() => choose(withGnu(id, isGnu(standard)))}
                />
                <b>
                  <bdi>{id.toUpperCase()}</bdi> {year && <span>{year}</span>}
                </b>
                {detail && <small>{t(detail)}</small>}
              </label>
            ))}
          </div>
          <label className="setup-gnu">
            <input
              type="checkbox"
              checked={isGnu(standard)}
              onChange={(e) => choose(withGnu(standard, e.target.checked))}
            />
            <span>
              {t("GNU extensions")}
              <small>
                {t("What GCC adds to the standard and allows by default.")}
              </small>
            </span>
          </label>
        </section>
        <section>
          <header>
            <h3 id="setup-strictness">{t("How strict should it be?")}</h3>
          </header>
          <div
            className="setup-cards"
            role="radiogroup"
            aria-labelledby="setup-strictness"
          >
            {strictnessLevels.map((level, i) => (
              <label key={level} title={strictnessOptions(level) || undefined}>
                <input
                  type="radio"
                  name="strictness"
                  data-focus={level === strictness || undefined}
                  checked={level === strictness}
                  onChange={() => setStrictness(level)}
                />
                <b>
                  {t(strictnessNames[level])} <LuckyClover leaves={i + 1} />
                </b>
                <small>{t(strictnessDetails[level])}</small>
              </label>
            ))}
          </div>
        </section>
        <SampleCode language={language} strictness={strictness} />
        <div className="actions">
          <p className="muted">
            {t("You can change all of this later in Settings, Compiler.")}
          </p>
          <button type="button" onClick={() => finish({})}>
            {t("Skip")}
          </button>
          <button className="primary">{t("Start coding")}</button>
        </div>
      </form>
    </Modal>
  );
}
