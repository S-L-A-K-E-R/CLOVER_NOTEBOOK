import { useState } from "react";
import { CircleUserRound } from "lucide-react";
import type { Account } from "../sync/github";
import "./repository.css";
import { t } from "../i18n/translate";

// Twice the largest size it is shown at, for sharp screens.
const pictureSize = 96;

export function AccountPicture({ account }: { account: Account }) {
  const [failed, setFailed] = useState<string>();
  const { picture } = account;
  if (!picture || picture === failed)
    return <CircleUserRound className="account-picture" />;
  const url = new URL(picture);
  url.searchParams.set("s", String(pictureSize));
  return (
    <img
      className="account-picture"
      src={url.href}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(picture)}
    />
  );
}

export const ConnectedAs = ({ account }: { account: Account }) => (
  <div className="connected-as">
    <AccountPicture account={account} />
    <span>
      <small>{t("Connected as")}</small>
      <b title={account.name}>{account.login}</b>
    </span>
  </div>
);
