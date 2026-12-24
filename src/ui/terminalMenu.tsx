import { ClipboardPaste, Copy, ScrollText, Sprout, Trash2 } from "lucide-react";
import { t } from "../i18n/translate";
import type { Action } from "../workbench/types";

// What a right click in the terminal offers. An action that is missing has
// nothing to work on at that moment.
export function terminalActions({
  copySelection,
  copyAll,
  paste,
  clear,
  plants,
  showPlants,
}: {
  copySelection?: () => void;
  copyAll?: () => void;
  paste?: () => void;
  clear?: () => void;
  plants: boolean;
  showPlants: (shown: boolean) => void;
}): Action[] {
  const action = (run?: () => void) => ({
    do: run ?? (() => {}),
    disabled: !run,
  });
  return [
    {
      label: t("Copy"),
      key: "Ctrl C",
      icon: <Copy />,
      ...action(copySelection),
    },
    {
      label: t("Paste"),
      key: "Ctrl V",
      icon: <ClipboardPaste />,
      ...action(paste),
    },
    {
      label: t("Copy terminal"),
      icon: <ScrollText />,
      ...action(copyAll),
      divider: true,
    },
    { label: t("Clear terminal"), icon: <Trash2 />, ...action(clear) },
    {
      label: t("Plant animation"),
      icon: <Sprout />,
      checked: plants,
      do: () => showPlants(!plants),
      divider: true,
    },
  ];
}
