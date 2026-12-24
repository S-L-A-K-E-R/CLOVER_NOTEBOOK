import { t } from "../i18n/translate.ts";
/** Reads what is at an address into the address itself, as a data: URL. */
export async function dataUrl(address: string) {
  const response = await fetch(address);
  if (!response.ok) throw Error(t("Could not load {address}.", { address }));
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
