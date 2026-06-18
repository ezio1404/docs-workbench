import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type CommandPaletteContextValue = {
  commandPaletteOpen: boolean;
  commandQuery: string;
  closeCommandPalette: () => void;
  setCommandQuery: (value: string) => void;
  toggleCommandPalette: () => void;
};

const CommandPaletteContext = createContext<CommandPaletteContextValue | null>(null);

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");

  const closeCommandPalette = useCallback(() => {
    setCommandPaletteOpen(false);
  }, []);

  const toggleCommandPalette = useCallback(() => {
    setCommandPaletteOpen((value) => !value);
  }, []);

  // Mod+K dispatch lives in the global keyboard registry
  // (features/keyboard/useAppShortcuts.ts) — no per-component listeners.
  const value = useMemo(
    () => ({
      commandPaletteOpen,
      commandQuery,
      closeCommandPalette,
      setCommandQuery,
      toggleCommandPalette,
    }),
    [closeCommandPalette, commandPaletteOpen, commandQuery, toggleCommandPalette],
  );

  return <CommandPaletteContext.Provider value={value}>{children}</CommandPaletteContext.Provider>;
}

export function useCommandPalette() {
  const context = useContext(CommandPaletteContext);
  if (!context) {
    throw new Error("useCommandPalette must be used inside CommandPaletteProvider");
  }
  return context;
}
