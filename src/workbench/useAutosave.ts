import { useEffect, useRef, useState } from "react";
import { persist, StorageConflict, type Saved } from "../storage";
import { motionAllowed, motionTime } from "../ui/motion";
import type { Notify } from "../notice";
import { msg, t } from "../i18n/translate.ts";

const savedLocally = msg("Saved locally");
const unsaved = msg("Unsaved · export a copy");
const writeDelay = 180;
const tipDuration = 3500;
// Pressing Ctrl+S this often within a minute earns one autosave reminder.
const tipAfter = 5;
const tipWindow = 60_000;
const tipCooldown = 15 * 60_000;

export function useAutosave({
  data,
  initial,
  writable,
  notify,
  dialogOpen,
  noticeOpen,
}: {
  data: Saved;
  // What storage already holds, or undefined to write as soon as possible.
  initial?: Saved;
  writable: boolean;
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

  const badgeRef = useRef<HTMLSpanElement>(null);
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
        () => {
          if (active) {
            setMessage(savedLocally);
            setStored({ workspace, settings, versions, others });
          }
        },
        (e) => {
          if (active) {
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
  }, [workspace, settings, versions, writable, dirty, others]);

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
    isSaved: message === savedLocally && !dirty,
    status: healthy && dirty ? t("Saving…") : t(message),
    showTip: tip && healthy && !dirty && !noticeOpen && !dialogOpen,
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
