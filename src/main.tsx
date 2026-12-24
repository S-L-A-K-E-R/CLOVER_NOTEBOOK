import { createRoot } from "react-dom/client";
import App from "./App";
import {
  firstSettings,
  persist,
  restore,
  starter,
  type Saved,
} from "./storage";
import { previewedScene } from "./loading/preview";
import { switchLanguage, takeLinkedLanguage } from "./i18n/load";
import { loadLibraryFunctions } from "./editor/signatures";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "./ui/scale.css";
import "./style.css";
import "./chrome.css";
import "./ui/glass.css";
import "./ui/compact.css";
import "./ui/motion.css";
import "./ui/direction.css";

// ?loading in the address shows only the loading screen.
if (previewedScene(location.search) === undefined) {
  const root = createRoot(document.getElementById("root")!);
  const linkedLanguage = takeLinkedLanguage();
  restore()
    .then(
      (initial) => ({ initial, writable: true }),
      () => ({
        initial: {
          workspace: starter(),
          settings: firstSettings(),
          versions: [],
        } as Saved,
        writable: false,
      }),
    )
    .then(async ({ initial, writable }) => {
      // A choice made here wins over the language of a link.
      if (initial.settings.language === "auto" && linkedLanguage !== "auto") {
        initial.settings = { ...initial.settings, language: linkedLanguage };
        if (writable) await persist(initial).catch(() => {});
      }
      // Without a connection it can fail, and then everything is in English.
      await switchLanguage(initial.settings.language).catch(() => {});
      root.render(<App initial={initial} writable={writable} />);
    })
    // Ends the help for a slow or failed start in index.html.
    .then(() => dispatchEvent(new Event("clover-ready")))
    // Without them, the editor only misses help. The next start tries again.
    .then(() => loadLibraryFunctions().catch(() => {}));
}
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
