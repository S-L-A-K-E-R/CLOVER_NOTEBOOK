import { useEffect, useState } from "react";
import { err } from "../runtime/protocol";
import { loadSignIn, saveSignIn } from "../storage";
import {
  chooseRepositoriesUrl,
  createSession,
  prepareSignIn,
  readCode,
  type PendingSignIn,
} from "../sync/signIn";
import { canSignIn, signInSetup } from "../sync/signInSetup";

// The window that was open when the user left for github.com.
export type SignInPlace = "sync" | "open-repository";
type Left = {
  place: SignInPlace;
  pending?: PendingSignIn;
  // The part after "#" of the link the user was opening.
  link?: string;
};

// This tab's own storage, which survives the visit to github.com.
const leftName = "clover-github-left";
function takeLeft(): Left | undefined {
  const saved = sessionStorage.getItem(leftName);
  sessionStorage.removeItem(leftName);
  return saved ? JSON.parse(saved) : undefined;
}
function leave(url: string, left: Left) {
  sessionStorage.setItem(leftName, JSON.stringify(left));
  location.assign(url);
}

// Holds the GitHub sign-in. It lives above the workbench, like the connection.
export function useSignIn() {
  const [signedIn, setSignedIn] = useState(false);
  const [ready, setReady] = useState(!canSignIn);
  const [returned, setReturned] = useState<{
    place: SignInPlace;
    problem?: string;
  }>();
  const [session] = useState(() =>
    createSession({
      setup: signInSetup,
      load: loadSignIn,
      save: saveSignIn,
      lock: (work) =>
        navigator.locks.request("clover-github-sign-in", work) as ReturnType<
          typeof work
        >,
      onEnd: () => setSignedIn(false),
    }),
  );
  useEffect(() => {
    if (!canSignIn) return;
    const query = new URLSearchParams(location.search);
    const fromSignIn = query.has("state") && !query.has("setup_action");
    const fromChoosing = query.has("setup_action");
    const update = () =>
      loadSignIn()
        .then(
          (saved) => setSignedIn(!!saved),
          () => {},
        )
        .finally(() => setReady(true));
    if (!fromSignIn && !fromChoosing) {
      void update();
      return;
    }
    // A code works once, and must not stay in the address or the history.
    history.replaceState(null, "", location.pathname + location.hash);
    const left = takeLeft();
    const place = left?.place ?? "open-repository";
    (async () => {
      let problem: string | undefined;
      try {
        if (fromSignIn) await session.finish(readCode(query, left?.pending));
      } catch (error) {
        problem = err(error);
      }
      await update();
      // Continues as if the user had just clicked the link.
      if (left?.link && !problem) location.hash = left.link;
      else if (left || problem) setReturned({ place, problem });
    })();
  }, [session]);

  return {
    available: canSignIn,
    signedIn,
    // Whether it is known if the user is signed in.
    ready,
    fetcher: session.fetch,
    // Set once after coming back from github.com.
    returned,
    clearReturned: () => setReturned(undefined),
    async start(place: SignInPlace, link?: string) {
      const { url, pending } = await prepareSignIn(
        signInSetup,
        new URL("./", location.href).href,
      );
      leave(url, { place, pending, link });
    },
    chooseRepositories: (place: SignInPlace) =>
      leave(chooseRepositoriesUrl(signInSetup), { place }),
    async signOut() {
      await session.end();
      setSignedIn(false);
    },
  };
}
export type SignInState = ReturnType<typeof useSignIn>;
