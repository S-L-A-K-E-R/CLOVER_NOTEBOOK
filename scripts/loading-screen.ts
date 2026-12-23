import { build, type Plugin } from "vite";

const entry = "src/loading/start.ts";

/**
 * Writes the loading screen into index.html, in place of a comment. It is built
 * apart from the app, so it runs before the browser has downloaded the app.
 */
export function loadingScreen(): Plugin {
  return {
    name: "loading-screen",
    transformIndexHtml: {
      order: "post",
      async handler(html, { server }) {
        const mark = "<!--loading-screen-->";
        if (!html.includes(mark))
          throw Error(`index.html needs ${mark} for the loading screen.`);
        const script = server
          ? `<script type="module" src="/${entry}"></script>`
          : `<script>${await bundle()}</script>`;
        return html.replace(mark, () => script);
      },
    },
  };
}

async function bundle() {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: "warn",
    build: {
      write: false,
      target: "es2022",
      rolldownOptions: { input: entry, output: { format: "iife" } },
    },
  });
  const [output] = [result].flat();
  if (!("output" in output)) throw Error("The loading screen was not built.");
  const [{ code }] = output.output;
  // The script would end early at this text, even inside a string.
  return code.trim().replaceAll("</script", "<\\/script");
}
