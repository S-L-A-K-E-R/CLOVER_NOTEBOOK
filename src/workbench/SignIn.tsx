import { useState } from "react";
import { err } from "../runtime/protocol";
import type { SignInPlace, SignInState } from "./useSignIn";
import { t } from "../i18n/translate";

// The first page of the GitHub windows. A key remains possible, for people who
// can't or don't want to use the sign-in.
export function SignInPage({
  signIn,
  place,
  useKey,
  children,
}: {
  signIn: SignInState;
  place: SignInPlace;
  useKey: () => void;
  children: React.ReactNode;
}) {
  return (
    <>
      <p>{children}</p>
      <p className="muted">
        {t(
          "You choose on GitHub which repositories Clover can use. Your code goes straight from this browser to GitHub. On a shared computer, sign out when you finish.",
        )}
      </p>
      <div className="actions">
        <button onClick={useKey}>{t("Use a key instead")}</button>
        <SignInButton signIn={signIn} place={place} />
      </div>
    </>
  );
}

export function SignInButton({
  signIn,
  place,
  link,
}: {
  signIn: SignInState;
  place: SignInPlace;
  // Opened after coming back: the part of a link after its "#".
  link?: string;
}) {
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button
        className="primary"
        data-focus
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          signIn.start(place, link).catch((problem) => {
            setError(err(problem));
            setLeaving(false);
          });
        }}
      >
        {leaving ? t("Opening GitHub…") : t("Sign in with GitHub")}
      </button>
    </>
  );
}
