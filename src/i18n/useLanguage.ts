import { useEffect, useSyncExternalStore } from "react";
import type { LanguageSetting } from "./languages";
import { switchLanguage } from "./load";
import { currentLanguage, onLanguageChange } from "./translate";

/**
 * Renders a component again when the language changes. The workbench does this
 * for everything inside it, except for components in memo().
 */
export const useCurrentLanguage = () =>
  useSyncExternalStore(onLanguageChange, currentLanguage);

/** Follows the setting. */
export function useLanguage(setting: LanguageSetting, onFail: () => void) {
  useCurrentLanguage();
  useEffect(() => {
    switchLanguage(setting).catch(onFail);
  }, [setting]);
}
