import { useCallback, useEffect, useRef } from "react";
import { flushSync } from "react-dom";

import { selectReaderIntent } from "@/features/reader/readerSelectionStore";

type OpenOptions = { pin?: boolean };
type Open = (path: string, options?: OpenOptions) => void;

// Opening a document re-renders the reader and lays out the whole page body.
// When opens arrive faster than that (rapid clicking, a slow machine), running
// each one in turn makes the screen trail the clicks by the whole queue. So the
// tree highlight moves at once (a store update that re-renders two rows), and
// at most one document opens per frame: the latest. An open that was overtaken
// before its frame is never rendered, so the wait is bounded by one open.
// Measure with tools/reader-rapid-switch-cdp-measure.cjs.
export function useLatestOpenPerFrame(open: Open): Open {
  // Latest-ref: `open` changes identity on every switch, and the returned
  // callback must not, or every memo(TreeItems) row re-renders.
  const openRef = useRef(open);
  openRef.current = open;
  const pendingRef = useRef<{ path: string; options: OpenOptions } | null>(null);
  const frameRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  return useCallback((path, options = {}) => {
    selectReaderIntent(path);
    const pending = pendingRef.current;
    // A double-click is two opens of one path: the pin of either one holds.
    const pin = options.pin || (pending?.path === path && pending.options.pin);
    pendingRef.current = { path, options: { ...options, pin: pin || undefined } };
    if (frameRef.current !== null) return;
    const flush = () => {
      frameRef.current = null;
      const next = pendingRef.current;
      pendingRef.current = null;
      // flushSync renders inside this frame. A plain update made in a frame
      // callback is rendered in a later task, so it would paint a frame late.
      if (next) flushSync(() => openRef.current(next.path, next.options));
    };
    // A hidden page gets no frames (a programmatic open while in the background).
    if (window.document.hidden) flush();
    else frameRef.current = window.requestAnimationFrame(flush);
  }, []);
}
