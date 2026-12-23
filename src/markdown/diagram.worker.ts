import mermaid, { MermaidError } from "mermaid";

// Draws Mermaid diagrams as SVG text. Diagrams can be anyone's: a worker has no
// page to change, and diagrams.ts can stop it when one takes too long.

export type DiagramRequest = { source: string; dark: boolean };
export type Drawing =
  | { svg: string; width: number }
  // `mistake` tells an error in the diagram from one in drawing it.
  | { error: string; mistake: boolean };

const post = (drawing: Drawing) => self.postMessage(drawing);

self.onmessage = async ({ data }: MessageEvent<DiagramRequest>) => {
  try {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: data.dark ? "dark" : "default",
    });
    const { svg, width } = await mermaid.render("diagram", data.source);
    post({ svg, width });
  } catch (error) {
    const code = error instanceof MermaidError ? error.code : "INTERNAL";
    post({
      error:
        code === "UNSUPPORTED_DIAGRAM"
          ? "The first line does not name a type of diagram that Mermaid has."
          : error instanceof Error
            ? error.message
            : String(error),
      mistake: code !== "INTERNAL" && code !== "NOT_LOADED",
    });
  }
};
