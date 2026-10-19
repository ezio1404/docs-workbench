import { create } from "zustand";

import { headingKey } from "@/lib/markdown/shared";
import type { Heading } from "@/lib/api";

// The reader's active heading (scroll spy, outline clicks, heading jumps). Kept
// outside ReaderProvider state so a heading change re-renders only what shows
// it (outline, section summary, URL sync) instead of the whole shell — it
// changes 2–3 times per file switch and once per section while scrolling.
export const useReaderHeading = create<{ key: string | null }>(() => ({ key: null }));

export function setReaderHeadingKey(key: string | null | ((previous: string | null) => string | null)) {
  const previous = useReaderHeading.getState().key;
  const next = typeof key === "function" ? key(previous) : key;
  if (next !== previous) useReaderHeading.setState({ key: next });
}

export function findActiveHeading(headings: Heading[] | undefined, key: string | null) {
  return key ? headings?.find((heading) => headingKey(heading) === key) : undefined;
}
