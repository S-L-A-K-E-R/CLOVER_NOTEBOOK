import { repositoryHash, type RepositoryLink } from "../links/link";
import { DownloadBar } from "../ui/DownloadBar";
import { Modal } from "../ui/common";
import { SignInButton } from "./SignIn";
import type { RepositoryState } from "./useRepository";
import type { SignInState } from "./useSignIn";
import { t } from "../i18n/translate";

// While a repository from a link downloads. The workspace replaces it.
export function OpenLinkDialog({
  link,
  repository: { opening, openError, cancelOpening, connected },
  signIn,
  retry,
  close,
}: {
  link: RepositoryLink;
  repository: RepositoryState;
  signIn: SignInState;
  retry: () => void;
  close: () => void;
}) {
  const cancel = () => {
    cancelOpening();
    close();
  };
  return (
    <Modal title={t("Opening {path}", { path: link.path })} close={cancel}>
      {openError ? (
        <>
          <p className="error" role="alert">
            {openError}
          </p>
          <div className="actions">
            <button onClick={retry}>{t("Try again")}</button>
            {!connected && signIn.available && (
              <SignInButton
                signIn={signIn}
                place="open-repository"
                link={repositoryHash(link)}
              />
            )}
          </div>
        </>
      ) : (
        <>
          <p role="status">
            {t(
              "Clover Notebook is preparing a workspace with this repository. Your own files stay as they are.",
            )}
          </p>
          <DownloadBar done={opening?.done ?? 0} total={opening?.total ?? 0} />
          <div className="actions">
            <button onClick={cancel}>{t("Cancel")}</button>
          </div>
        </>
      )}
    </Modal>
  );
}
