import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Fold } from "../ui/Fold";
import "./repository.css";
import { t } from "../i18n/translate";

// What most people never need.
export function AdvancedOptions({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="advanced-options">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown /> : <ChevronRight />}
        {t("Advanced options")}
      </button>
      <Fold open={open}>{children}</Fold>
    </div>
  );
}
