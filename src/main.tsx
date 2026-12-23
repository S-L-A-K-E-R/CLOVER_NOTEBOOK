import { createRoot } from "react-dom/client";
import App from "./App";
import { firstSettings, restore, starter } from "./storage";
import { previewedScene } from "./loading/preview";
import { loadLibraryFunctions } from "./editor/signatures";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "./ui/scale.css";
import "./style.css";
import "./chrome.css";
import "./ui/glass.css";
import "./ui/compact.css";
import "./ui/motion.css";

// ?loading in the address shows only the loading screen.
if (previewedScene(location.search) === undefined) {
  const root = createRoot(document.getElementById("root")!);
  restore()
    .then(
      (saved) => root.render(<App initial={saved} writable />),
      () => {
        root.render(
          <App
            initial={{
              workspace: starter(),
              settings: firstSettings(),
              versions: [],
            }}
            writable={false}
          />,
        );
      },
    )
    // Ends the help for a slow or failed start in index.html.
    .then(() => dispatchEvent(new Event("clover-ready")))
    // Without them, the editor only misses help. The next start tries again.
    .then(() => loadLibraryFunctions().catch(() => {}));
}
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
