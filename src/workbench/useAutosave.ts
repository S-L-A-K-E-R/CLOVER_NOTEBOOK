import { useEffect, useRef, useState } from "react";
import { persist, StorageConflict, type Saved } from "../storage";
import { motionAllowed, motionTime } from "../ui/motion";
import { isFull } from "../storageSpace";
import type { StorageSpace } from "./useStorageSpace";
import type { Notify } from "../notice";
import { msg, t } from "../i18n/translate.ts";

const savedLocally = msg("Saved locally");
const unsaved = msg("Unsaved · export a copy");
const full = msg("Not saved · storage is full");
const writeDelay = 180;
// Room can come back without a change in Clover, such as from deleted files.
const retryDelay = 15_000;
const tipDuration = 3500;
// Pressing Ctrl+S this often within a minute earns one autosave reminder.
const tipAfter = 5;
const tipWindow = 60_000;
const tipCooldown = 15 * 60_000;

export function useAutosave({
  data,
  initial,
  temporary = false,
  writable,
  space,
  notify,
  dialogOpen,
  noticeOpen,
}: {
  data: Saved;
  // What storage already holds, or undefined to write as soon as possible.
  initial?: Saved;
  // `initial` is not in storage, and need not be until it changes.
  temporary?: boolean;
  writable: boolean;
  space: StorageSpace;
  notify: Notify;
  dialogOpen: boolean;
  noticeOpen: boolean;
}) {
  const { workspace, settings, versions, others } = data;
  const [message, setMessage] = useState<string>(
    writable ? savedLocally : msg("Storage unavailable"),
  );
  const [stored, setStored] = useState<Saved | undefined>(initial);
  const healthy = message === savedLocally;
  const dirty =
    stored?.workspace !== workspace ||
    stored.settings !== settings ||
    stored.versions !== versions ||
    stored.others !== others;

  const unkept = temporary && !dirty && stored === initial;

  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((n) => n + 1);
  const blocked = message === full;
  useEffect(() => {
    if (!blocked || !dirty) return;
    const timer = window.setInterval(retry, retryDelay);
    return () => clearInterval(timer);
  }, [blocked, dirty]);
  // Also when another tab has saved, which any link that opens Clover can cause.
  const losing = dirty && (blocked || message === unsaved);
  useEffect(() => {
    if (!losing) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [losing]);
  const { low, firstWarning } = space;
  useEffect(() => {
    if (low && !blocked && firstWarning("low"))
      notify(
        t("Storage is almost full. Click the warning above the editor."),
        "error",
      );
  }, [low, blocked]);

  const badgeRef = useRef<HTMLButtonElement>(null);
  const recentSaves = useRef<number[]>([]);
  const remindAfter = useRef(0);
  const [tip, setTip] = useState(false);
  useEffect(() => {
    if (!tip) return;
    if (!healthy) {
      setTip(false);
      return;
    }
    const timer = window.setTimeout(() => setTip(false), tipDuration);
    return () => clearTimeout(timer);
  }, [tip, healthy]);

  useEffect(() => {
    if (!writable || !dirty) return;
    let active = true;
    let flushed = false;
    function write() {
      if (flushed) return;
      flushed = true;
      clearTimeout(id);
      persist({ workspace, settings, versions, others }).then(
        (cost) => {
          space.saved(workspace.files !== initial?.workspace.files, cost);
          if (active) {
            setMessage(savedLocally);
            setStored({ workspace, settings, versions, others });
          }
          if (cost === "downloads" && firstWarning(cost))
            notify(
              t(
                "Storage is full. Your work is saved, but the compiler will download again.",
              ),
              "error",
            );
          if (cost === "history" && firstWarning(cost))
            notify(
              t(
                "Storage is full. Your work is saved, but without the small steps in History.",
              ),
              "error",
            );
        },
        (e) => {
          if (isFull(e)) {
            space.refresh();
            if (!active) return;
            setMessage(full);
            // The badge keeps saying it, so later attempts stay quiet.
            if (!blocked)
              notify(
                t(
                  "Storage is full. Your last save is safe, but new changes are not saved.",
                ),
                "error",
              );
          } else if (active) {
            setMessage(unsaved);
            notify(
              e instanceof StorageConflict
                ? t(
                    "Newer work in another tab. Export these edits before reloading.",
                  )
                : t("Storage unavailable. Download a copy."),
              "error",
            );
          }
        },
      );
    }
    function onHidden() {
      if (document.visibilityState === "hidden") write();
    }
    const id = window.setTimeout(write, writeDelay);
    window.addEventListener("pagehide", write);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      active = false;
      clearTimeout(id);
      window.removeEventListener("pagehide", write);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [workspace, settings, versions, writable, dirty, others, attempt]);

  function highlight() {
    // Count distinct shortcuts only. Never cover a warning or claim a pending save succeeded.
    const now = Date.now();
    if (writable && healthy && !dialogOpen && now >= remindAfter.current) {
      recentSaves.current = recentSaves.current.filter(
        (t) => now - t < tipWindow,
      );
      if (recentSaves.current.push(now) >= tipAfter && !noticeOpen) {
        recentSaves.current = [];
        remindAfter.current = now + tipCooldown;
        setTip(true);
      }
    }
    if (badgeRef.current) glow(badgeRef.current);
  }
  return {
    badgeRef,
    healthy,
    dirty,
    isSaved: message === savedLocally && !dirty && !unkept,
    low,
    blocked,
    retry,
    status: unkept
      ? t("Saved once you edit it")
      : healthy && dirty
        ? t("Saving…")
        : healthy && low
          ? t("Saved · storage is almost full")
          : t(message),
    showTip: tip && healthy && !low && !dirty && !noticeOpen && !dialogOpen,
    highlight,
  };
}
export type Autosave = ReturnType<typeof useAutosave>;

function glow(badge: HTMLElement) {
  for (const animation of badge.getAnimations()) animation.cancel();
  const moving = motionAllowed();
  const lit = {
    offset: 0.3,
    color: "var(--save-highlight)",
    filter:
      "drop-shadow(0 0 3px color-mix(in srgb, currentColor 40%, transparent))",
  };
  badge.animate(
    moving
      ? [
          { offset: 0.15, transform: "translateX(-1.5px)" },
          { ...lit, transform: "translateX(1px)" },
          { offset: 0.5, transform: "none" },
        ]
      : [lit],
    // The glow also confirms a save when nothing may move.
    {
      duration: moving ? Math.min(motionTime(540), 1500) : 540,
      easing: "ease-out",
    },
  );
}
