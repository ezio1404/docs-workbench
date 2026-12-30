import { useCallback, useRef } from "react";

import {
  MAX_SPECULATIVE_EDITOR_READS_IN_FLIGHT,
  MAX_WARM_EDITOR_READS,
  WARM_EDITOR_READ_MAX_AGE_MS,
} from "@/features/editor/editorConstants";
import { readFileContent, type FileContentResult } from "@/lib/api";

type WarmRead = { startedAt: number; read: Promise<FileContentResult> };

export type WarmEditorReadOptions = {
  // A guess (pointer hover) rather than an open. Guesses are limited in number
  // so a pointer sweeping the tree cannot crowd out the request of a real click.
  speculative?: boolean;
};

function warmReadKey(vaultId: string, path: string) {
  return `${vaultId}\u0000${path}`;
}

function isFresh(read: WarmRead) {
  return performance.now() - read.startedAt < WARM_EDITOR_READ_MAX_AGE_MS;
}

/**
 * Reads of a document's raw text that start before its editor tab exists: on
 * hover and at click time, next to the reader's own request, instead of after
 * the document has rendered. The editor takes the started read when it opens
 * the tab. Nothing here causes a re-render.
 */
export function useWarmEditorReads(vaultId: string | null | undefined, hasSession: (path: string) => boolean) {
  const warmReadsRef = useRef(new Map<string, WarmRead>());
  const speculativeInFlightRef = useRef(0);

  const warmEditorContent = useCallback(
    (path: string, options: WarmEditorReadOptions = {}) => {
      if (!vaultId || hasSession(path)) return;
      const key = warmReadKey(vaultId, path);
      const warm = warmReadsRef.current;
      const existing = warm.get(key);
      if (existing && isFresh(existing)) return;
      const speculative = Boolean(options.speculative);
      if (speculative) {
        if (speculativeInFlightRef.current >= MAX_SPECULATIVE_EDITOR_READS_IN_FLIGHT) return;
        speculativeInFlightRef.current += 1;
      }
      const read = readFileContent(vaultId, path);
      // The consumer reports a failure; attaching a handler here keeps an
      // unconsumed one from surfacing as an unhandled rejection.
      const settle = () => {
        if (speculative) speculativeInFlightRef.current -= 1;
      };
      read.then(settle, settle);
      warm.delete(key);
      warm.set(key, { startedAt: performance.now(), read });
      while (warm.size > MAX_WARM_EDITOR_READS) {
        const oldest = warm.keys().next().value;
        if (oldest === undefined) break;
        warm.delete(oldest);
      }
    },
    [hasSession, vaultId],
  );

  /** The read started by warmEditorContent when it is recent, else a new read. */
  const readEditorContent = useCallback((path: string, selectedVaultId: string) => {
    const key = warmReadKey(selectedVaultId, path);
    const warmed = warmReadsRef.current.get(key);
    warmReadsRef.current.delete(key);
    return warmed && isFresh(warmed) ? warmed.read : readFileContent(selectedVaultId, path);
  }, []);

  return { warmEditorContent, readEditorContent };
}
