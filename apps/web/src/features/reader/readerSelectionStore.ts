import { create } from "zustand";

// Which document the sidebars highlight. Kept outside React state (ZenNotes /
// Orca pattern) so a file switch re-renders only the two tree rows whose
// selection flipped — not the shell controller and every tree level, which is
// what threading `selectedPath` through props did.
type ReaderSelectionState = {
  // Set on pointer-down / open intent, so the highlight paints before the
  // (possibly slow) document open finishes.
  intentPath: string | null;
  // Mirrors the reader's pending-or-active document (synced by the shell).
  activePath: string | null;
};

export const useReaderSelection = create<ReaderSelectionState>(() => ({ intentPath: null, activePath: null }));

const INTENT_TIMEOUT_MS = 5000;
let intentTimer: number | undefined;

export function selectReaderIntent(path: string) {
  window.clearTimeout(intentTimer);
  useReaderSelection.setState({ intentPath: path });
  // A failed or aborted open must not leave the highlight stuck on the intent.
  intentTimer = window.setTimeout(() => {
    if (useReaderSelection.getState().intentPath === path) useReaderSelection.setState({ intentPath: null });
  }, INTENT_TIMEOUT_MS);
}

export function syncReaderActivePath(path: string | null) {
  const { intentPath } = useReaderSelection.getState();
  useReaderSelection.setState({ activePath: path, intentPath: intentPath === path ? null : intentPath });
}

export function selectedReaderPath(state: ReaderSelectionState) {
  return state.intentPath ?? state.activePath;
}
