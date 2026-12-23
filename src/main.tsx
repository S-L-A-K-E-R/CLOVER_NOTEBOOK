import { createRoot } from "react-dom/client";
import App from "./App";
import { restore, starter } from "./storage";
import { defaults } from "./model";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "./ui/scale.css";
import "./style.css";
import "./chrome.css";
import "./ui/glass.css";
import "./ui/compact.css";
import "./ui/motion.css";

const root = createRoot(document.getElementById("root")!);
restore().then(
  (saved) => root.render(<App initial={saved} writable />),
  () => {
    root.render(
      <App
        initial={{ workspace: starter(), settings: defaults, versions: [] }}
        writable={false}
      />,
    );
  },
);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
