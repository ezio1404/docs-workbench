import { useState } from "react";

import { useCommandPalette } from "@/features/command-palette/CommandPaletteProvider";
import type { KeyboardBinding } from "@/features/keyboard/keyboardRegistry";
import { useDesktopMenuBridge } from "@/features/keyboard/useDesktopMenuBridge";
import { useKeyboardDispatcher } from "@/features/keyboard/useKeyboardDispatcher";
import { useReader } from "@/features/reader/ReaderProvider";
import { useTheme, type ThemeMode } from "@/features/theme/ThemeProvider";
import type { ReaderPaginationState, WorkspacePage } from "@/lib/workbench";

const THEME_MODE_CYCLE: ThemeMode[] = ["light", "dark", "auto"];

export function useAppShortcuts({
  activatePage,
  activePage,
  openReaderTab,
  readerPagination,
}: {
  activatePage: (page: WorkspacePage) => void;
  activePage: WorkspacePage;
  openReaderTab: (path: string) => void;
  readerPagination: ReaderPaginationState;
}) {
  const { toggleCommandPalette } = useCommandPalette();
  const { activeDocument, openDocumentTabs, readerFocusMode, readerRightPanelTab, setReaderFocusMode, setReaderRightPanelTab } = useReader();
  const { themeMode, setThemeMode } = useTheme();
  const [sheetOpen, setSheetOpen] = useState(false);

  const cycleThemeMode = () => {
    const index = THEME_MODE_CYCLE.indexOf(themeMode);
    setThemeMode(THEME_MODE_CYCLE[(index + 1) % THEME_MODE_CYCLE.length]);
  };

  const stepReaderTab = (delta: number) => {
    if (openDocumentTabs.length === 0) return;
    const index = openDocumentTabs.findIndex((tab) => tab.path === activeDocument?.path);
    const next = openDocumentTabs[(index + delta + openDocumentTabs.length) % openDocumentTabs.length];
    if (next && next.path !== activeDocument?.path) openReaderTab(next.path);
  };

  const bindings: KeyboardBinding[] = [
    {
      id: "command-palette",
      keys: "mod+k",
      description: "Toggle command palette",
      allowInTextEntry: true,
      handler: toggleCommandPalette,
    },
    {
      id: "next-reader-tab",
      keys: "]",
      description: "Next reader tab",
      handler: () => stepReaderTab(1),
    },
    {
      id: "previous-reader-tab",
      keys: "[",
      description: "Previous reader tab",
      handler: () => stepReaderTab(-1),
    },
    {
      id: "jump-outline",
      keys: "o",
      description: "Jump to outline panel",
      handler: () => {
        setReaderRightPanelTab("outline");
        activatePage("reader");
      },
    },
    {
      id: "focus-search",
      keys: "/",
      description: "Focus search",
      handler: () => {
        activatePage("search");
        // The search workspace is lazy-loaded; retry until its input mounts.
        const focusSearchInput = (attempt: number) => {
          const input = document.querySelector<HTMLInputElement>("[data-search-input]");
          if (input) {
            input.focus();
            return;
          }
          if (attempt < 10) window.setTimeout(() => focusSearchInput(attempt + 1), 150);
        };
        window.requestAnimationFrame(() => focusSearchInput(0));
      },
    },
    {
      id: "toggle-connections",
      keys: "c",
      description: "Toggle connections panel",
      handler: () => {
        setReaderRightPanelTab(readerRightPanelTab === "connections" ? "outline" : "connections");
        activatePage("reader");
      },
    },
    {
      id: "cycle-theme",
      keys: "t",
      description: "Cycle theme (light / dark / auto)",
      handler: cycleThemeMode,
    },
    {
      id: "toggle-focus-mode",
      keys: "f",
      description: "Toggle focus (zen) mode",
      handler: () => {
        const next = !readerFocusMode;
        setReaderFocusMode(next);
        if (next) activatePage("reader");
      },
    },
    {
      id: "shortcuts-help",
      keys: "?",
      description: "Show keyboard shortcuts",
      handler: () => setSheetOpen((value) => !value),
    },
  ];
  // Arrow keys page through the reading sequence. Registered only while the
  // Reader is active and a target exists, so the dispatcher never swallows
  // left/right elsewhere (it preventDefaults on any key match).
  if (activePage === "reader" && readerPagination.previous) {
    const previous = readerPagination.previous;
    bindings.push({
      id: "previous-document",
      keys: "arrowleft",
      description: "Previous document in sequence",
      handler: () => openReaderTab(previous.path),
    });
  }
  if (activePage === "reader" && readerPagination.next) {
    const next = readerPagination.next;
    bindings.push({
      id: "next-document",
      keys: "arrowright",
      description: "Next document in sequence",
      handler: () => openReaderTab(next.path),
    });
  }
  if (sheetOpen) {
    bindings.push({
      id: "close-shortcuts",
      keys: "escape",
      description: "Close shortcuts sheet",
      allowInTextEntry: true,
      handler: () => setSheetOpen(false),
    });
  }
  // Esc leaves focus mode — the only chrome left in zen is the Exit button, so a
  // keyboard escape hatch is essential. Works while editing (allowInTextEntry).
  if (readerFocusMode && !sheetOpen) {
    bindings.push({
      id: "exit-focus-mode",
      keys: "escape",
      description: "Exit focus (zen) mode",
      allowInTextEntry: true,
      handler: () => setReaderFocusMode(false),
    });
  }

  useKeyboardDispatcher(bindings);
  useDesktopMenuBridge(bindings);

  return {
    shortcutsSheet: {
      bindings: bindings.filter((binding) => binding.id !== "close-shortcuts"),
      onClose: () => setSheetOpen(false),
      open: sheetOpen,
    },
  };
}
