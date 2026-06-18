import { memo, useEffect, useRef, useState, type ReactNode } from "react";

import { useReaderResourceCache } from "@/features/reader-cache/ReaderResourceCacheProvider";

const PREVIEW_MAX_CHARS = 480;
const PEEK_RETRY_MS = 150;
const PEEK_MAX_ATTEMPTS = 12;

// Hover state lives entirely inside this component so opening a preview never
// re-renders the panel list or the reader pane (Phase 1 perf discipline).
export const DocumentHoverPreview = memo(function DocumentHoverPreview({
  children,
  onPrefetch,
  path,
  vaultId,
}: {
  children: ReactNode;
  onPrefetch?: (path: string) => void;
  path: string;
  vaultId: string;
}) {
  const readerCache = useReaderResourceCache();
  const [open, setOpen] = useState(false);
  // undefined = still loading, null = gave up waiting for the cache.
  const [snippet, setSnippet] = useState<string | null | undefined>(undefined);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    setSnippet(undefined);
    onPrefetch?.(path);
    let attempt = 0;
    const peek = () => {
      pollTimerRef.current = null;
      const document = readerCache.peekDocument(vaultId, path);
      if (document) {
        const clean = document.content.trim();
        setSnippet(clean.slice(0, PREVIEW_MAX_CHARS) + (clean.length > PREVIEW_MAX_CHARS ? "…" : ""));
        return;
      }
      attempt += 1;
      if (attempt >= PEEK_MAX_ATTEMPTS) {
        setSnippet(null);
        return;
      }
      pollTimerRef.current = window.setTimeout(peek, PEEK_RETRY_MS);
    };
    peek();
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [onPrefetch, open, path, readerCache, vaultId]);

  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <div
          className="pointer-events-none absolute right-full top-0 z-30 mr-2 w-72 rounded-md border bg-popover p-3 text-popover-foreground shadow-md"
          role="tooltip"
        >
          <div className="mb-1 truncate text-xs font-semibold">{path}</div>
          {snippet === undefined ? (
            <div className="text-xs text-muted-foreground">Loading preview…</div>
          ) : snippet === null ? (
            <div className="text-xs text-muted-foreground">Preview unavailable.</div>
          ) : (
            <pre className="max-h-48 overflow-hidden whitespace-pre-wrap break-words font-sans text-xs text-muted-foreground">
              {snippet || "Empty document."}
            </pre>
          )}
        </div>
      )}
    </div>
  );
});
