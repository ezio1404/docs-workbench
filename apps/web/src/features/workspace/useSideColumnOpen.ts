import { useCallback, useState, useSyncExternalStore } from "react";

// Below Tailwind's `lg`, where the workspace is one column.
const NARROW_SCREEN = "(max-width: 1023px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(NARROW_SCREEN);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Whether a side column (Sources, or the reader's panel) is open. On a wide
 * screen this is a saved preference. On a narrow one an open column covers the
 * document, so it starts closed and never touches the saved preference.
 */
export function useSideColumnOpen(load: () => boolean, save: (open: boolean) => void) {
  const narrow = useSyncExternalStore(subscribe, () => window.matchMedia(NARROW_SCREEN).matches);
  const [savedOpen, setSavedOpen] = useState(load);
  const [narrowOpen, setNarrowOpen] = useState(false);
  const open = narrow ? narrowOpen : savedOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      if (narrow) {
        setNarrowOpen(next);
        return;
      }
      setSavedOpen(next);
      save(next);
    },
    [narrow, save],
  );
  // After picking something in the column: uncover the document.
  const closeIfNarrow = useCallback(() => setNarrowOpen(false), []);

  return { open, setOpen, closeIfNarrow };
}
