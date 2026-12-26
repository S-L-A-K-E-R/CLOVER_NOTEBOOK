import { useEffect, useRef, useState } from "react";
import type { Doc, Settings, Workspace } from "../model";
import type { Problem } from "../notebook";
import type { Runner } from "./useRunner";

// Long enough to finish a word or a line.
const pause = 700;
const nothing: { problems: Problem[]; owner: string } = {
  problems: [],
  owner: "",
};

/**
 * The problems to show: those of the last build, or once the user changed
 * something, those that Clang finds shortly after they stop typing.
 */
export function useLiveCheck(
  workspace: Workspace,
  file: Doc | undefined,
  settings: Settings,
  runner: Runner,
) {
  const [found, setFound] = useState(nothing);
  const { check, busy, ready, owner } = runner;
  const built = runner.problems.length ? runner.problems : undefined;
  // The compiler is large, so opening a file to read it does not download it.
  const typed = useRef(false);
  const seen = useRef(file);
  if (
    file !== seen.current &&
    file?.id === seen.current?.id &&
    sourceOf(file) !== sourceOf(seen.current)
  )
    typed.current = true;
  seen.current = file;

  // Keeps the marks of a build in place when the first edit clears them.
  useEffect(() => {
    if (built) setFound({ problems: built, owner });
  }, [built, owner]);
  const on = settings.liveCheck && !busy && !built;
  useEffect(() => {
    if (!settings.liveCheck) setFound(nothing);
    if (!on || !file || !(typed.current || ready)) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      const problems = await check(file);
      if (current && problems) setFound({ problems, owner: file.id });
    }, pause);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [
    on,
    ready,
    file,
    workspace.files,
    settings.liveCheck,
    settings.standard,
    settings.cppStandard,
    settings.strictness,
  ]);
  return built ? { problems: built, owner } : found;
}

const sourceOf = (file?: Doc) =>
  file?.cells?.map((cell) => cell.source).join("\n") ?? file?.source;
