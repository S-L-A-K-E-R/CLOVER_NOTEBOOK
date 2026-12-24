import { t } from "../i18n/translate";
// Named like the password of a sign-in form, so password managers can fill it.
export function KeyField({
  value,
  change,
}: {
  value: string;
  change: (key: string) => void;
}) {
  return (
    <label>
      {t("Key")}
      <input
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="github_pat_…"
        required
        data-focus
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
