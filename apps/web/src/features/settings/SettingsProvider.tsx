import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type SettingsCategoryId = "appearance" | "typography" | "editor";

type SettingsContextValue = {
  open: boolean;
  category: SettingsCategoryId;
  setOpen: (open: boolean) => void;
  setCategory: (category: SettingsCategoryId) => void;
  // Open the dialog, optionally jumping straight to a category (e.g. the header
  // theme picker opens "appearance"). Lets the command palette / keyboard / the
  // picker all drive the single controlled SettingsDialog.
  openSettings: (category?: SettingsCategoryId) => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<SettingsCategoryId>("appearance");

  const openSettings = useCallback((next?: SettingsCategoryId) => {
    if (next) setCategory(next);
    setOpen(true);
  }, []);

  const value = useMemo(
    () => ({ open, category, setOpen, setCategory, openSettings }),
    [open, category, openSettings],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used inside SettingsProvider");
  }
  return context;
}
