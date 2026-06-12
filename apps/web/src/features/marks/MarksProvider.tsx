import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";

import { type Annotation, type Bookmark, type ReadResult } from "@/lib/api";
import { useReaderResourceCache } from "@/features/reader-cache/ReaderResourceCacheProvider";
import { emitReaderPerf } from "@/features/reader-cache/readerPerf";
import { clearMarksQueries } from "@/features/reader-cache/readerSidecarQueryBridge";
import { qk } from "@/lib/queryKeys";
import { isTextContextDocument } from "@/lib/workbench";
import type { ReaderSelection } from "@/components/ReaderWorkspace";

export type BookmarkColor = "yellow" | "green" | "blue" | "pink" | "purple";

type Updater<T> = T | ((previous: T) => T);

type MarksState = {
  annotations: Annotation[];
  bookmarks: Bookmark[];
  pendingSelection: ReaderSelection | null;
  annotationComment: string;
  bookmarkMessage: string;
  bookmarkColor: BookmarkColor;
  annotationSaving: boolean;
  bookmarkSaving: boolean;
  annotationError: string;
  bookmarkError: string;
  activeAnnotationId: string | null;
  activeBookmarkId: string | null;
};

type MarksCacheEntry = {
  annotations: Annotation[];
  bookmarks: Bookmark[];
};

type MarksQueryEntry = {
  annotations?: Annotation[];
  bookmarks?: Bookmark[];
};

type SettledMarksOutcome = {
  annotations: { data: Annotation[]; error: string };
  bookmarks: { data: Bookmark[]; error: string };
};

type MarksAction =
  | { type: "marks/loadStarted" }
  | { type: "marks/loadSucceeded"; annotations: Annotation[]; bookmarks: Bookmark[] }
  | { type: "marks/loadSkipped" }
  | { type: "marks/loadSettled"; outcome: SettledMarksOutcome }
  | { type: "annotations/replaced"; annotations: Annotation[] }
  | { type: "bookmarks/replaced"; bookmarks: Bookmark[] }
  | { type: "pendingSelection/changed"; selection: ReaderSelection | null }
  | { type: "pendingSelection/cancelled" }
  | { type: "annotationComment/changed"; value: string }
  | { type: "bookmarkMessage/changed"; value: string }
  | { type: "bookmarkColor/changed"; value: BookmarkColor }
  | { type: "annotationSaving/changed"; value: boolean }
  | { type: "bookmarkSaving/changed"; value: boolean }
  | { type: "annotationError/changed"; value: string }
  | { type: "bookmarkError/changed"; value: string }
  | { type: "activeAnnotationId/changed"; value: Updater<string | null> }
  | { type: "activeBookmarkId/changed"; value: Updater<string | null> }
  | { type: "activeHighlight/cleared" }
  | { type: "pendingSelection/started"; selection: ReaderSelection }
  | { type: "annotation/saveSucceeded"; annotations: Annotation[]; savedId: string | null }
  | { type: "bookmark/saveSucceeded"; bookmarks: Bookmark[]; savedId: string | null }
  | { type: "marks/reset" };

type MarksContextValue = MarksState & {
  clearActiveHighlight: () => void;
  cancelPendingSelection: () => void;
  primeMarksCache: (vaultId: string, path: string, entry: MarksCacheEntry) => void;
  resetMarks: () => void;
  setActiveAnnotationId: (value: Updater<string | null>) => void;
  setActiveBookmarkId: (value: Updater<string | null>) => void;
  setAnnotationComment: (value: string) => void;
  setAnnotationError: (value: string) => void;
  setAnnotations: (annotations: Annotation[]) => void;
  setAnnotationSaving: (value: boolean) => void;
  setBookmarkColor: (value: BookmarkColor) => void;
  setBookmarkError: (value: string) => void;
  setBookmarks: (bookmarks: Bookmark[]) => void;
  setBookmarkMessage: (value: string) => void;
  setBookmarkSaving: (value: boolean) => void;
  setPendingSelection: (selection: ReaderSelection | null) => void;
  startPendingSelection: (selection: ReaderSelection) => void;
  markAnnotationSaved: (annotations: Annotation[], savedId: string | null) => void;
  markBookmarkSaved: (bookmarks: Bookmark[], savedId: string | null) => void;
};

const initialMarksState: MarksState = {
  annotations: [],
  bookmarks: [],
  pendingSelection: null,
  annotationComment: "",
  bookmarkMessage: "",
  bookmarkColor: "yellow",
  annotationSaving: false,
  bookmarkSaving: false,
  annotationError: "",
  bookmarkError: "",
  activeAnnotationId: null,
  activeBookmarkId: null,
};

const MarksContext = createContext<MarksContextValue | null>(null);

function resetDraftState(state: MarksState): MarksState {
  return {
    ...state,
    pendingSelection: null,
    annotationComment: "",
    bookmarkMessage: "",
    bookmarkColor: "yellow",
    annotationError: "",
    bookmarkError: "",
    activeAnnotationId: null,
    activeBookmarkId: null,
  };
}

function resolveUpdater<T>(previous: T, value: Updater<T>) {
  return typeof value === "function" ? (value as (previous: T) => T)(previous) : value;
}

function isAbortLikeError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

function hydrationErrorMessage(reason: unknown, kind: "annotations" | "bookmarks") {
  if (reason instanceof Error && reason.message) return reason.message;
  return kind === "annotations" ? "Could not load annotations" : "Could not load bookmarks";
}

function marksReducer(state: MarksState, action: MarksAction): MarksState {
  switch (action.type) {
    case "marks/loadStarted":
      return resetDraftState(state);
    case "marks/loadSucceeded":
      return { ...state, annotations: action.annotations, bookmarks: action.bookmarks };
    case "marks/loadSkipped":
      return { ...resetDraftState(state), annotations: [], bookmarks: [] };
    case "marks/loadSettled":
      return {
        ...resetDraftState(state),
        annotations: action.outcome.annotations.data,
        bookmarks: action.outcome.bookmarks.data,
        annotationError: action.outcome.annotations.error,
        bookmarkError: action.outcome.bookmarks.error,
      };
    case "annotations/replaced":
      return { ...state, annotations: action.annotations };
    case "bookmarks/replaced":
      return { ...state, bookmarks: action.bookmarks };
    case "pendingSelection/changed":
      return { ...state, pendingSelection: action.selection };
    case "pendingSelection/cancelled":
      return { ...state, pendingSelection: null, annotationComment: "", bookmarkMessage: "" };
    case "annotationComment/changed":
      return { ...state, annotationComment: action.value };
    case "bookmarkMessage/changed":
      return { ...state, bookmarkMessage: action.value };
    case "bookmarkColor/changed":
      return { ...state, bookmarkColor: action.value };
    case "annotationSaving/changed":
      return { ...state, annotationSaving: action.value };
    case "bookmarkSaving/changed":
      return { ...state, bookmarkSaving: action.value };
    case "annotationError/changed":
      return { ...state, annotationError: action.value };
    case "bookmarkError/changed":
      return { ...state, bookmarkError: action.value };
    case "activeAnnotationId/changed":
      return { ...state, activeAnnotationId: resolveUpdater(state.activeAnnotationId, action.value) };
    case "activeBookmarkId/changed":
      return { ...state, activeBookmarkId: resolveUpdater(state.activeBookmarkId, action.value) };
    case "activeHighlight/cleared":
      return { ...state, activeAnnotationId: null, activeBookmarkId: null };
    case "pendingSelection/started":
      return {
        ...state,
        pendingSelection: action.selection,
        annotationComment: "",
        bookmarkMessage: "",
        bookmarkColor: "yellow",
        annotationError: "",
        bookmarkError: "",
      };
    case "annotation/saveSucceeded":
      return {
        ...state,
        annotations: action.annotations,
        pendingSelection: null,
        annotationComment: "",
        activeAnnotationId: action.savedId,
        activeBookmarkId: null,
      };
    case "bookmark/saveSucceeded":
      return {
        ...state,
        bookmarks: action.bookmarks,
        pendingSelection: null,
        bookmarkMessage: "",
        bookmarkColor: "yellow",
        activeBookmarkId: action.savedId,
        activeAnnotationId: null,
      };
    case "marks/reset":
      return initialMarksState;
    default:
      return state;
  }
}

const MARKS_REQUEST_REFERRER = "marks-provider";

function getMarksQueryEntry(queryClient: QueryClient, vaultId: string, path: string): MarksQueryEntry {
  return {
    annotations: queryClient.getQueryData<Annotation[]>(qk.reader.annotations(vaultId, path)),
    bookmarks: queryClient.getQueryData<Bookmark[]>(qk.reader.bookmarks(vaultId, path)),
  };
}

function writeMarksQueryEntry(queryClient: QueryClient, vaultId: string, path: string, entry: MarksQueryEntry) {
  if (entry.annotations !== undefined) {
    queryClient.setQueryData(qk.reader.annotations(vaultId, path), entry.annotations);
  }
  if (entry.bookmarks !== undefined) {
    queryClient.setQueryData(qk.reader.bookmarks(vaultId, path), entry.bookmarks);
  }
}

export function MarksProvider({
  activeDocument,
  children,
  vaultId,
}: {
  activeDocument: ReadResult | null;
  children: ReactNode;
  vaultId: string;
}) {
  const [state, dispatch] = useReducer(marksReducer, initialMarksState);
  const queryClient = useQueryClient();
  const readerCache = useReaderResourceCache();
  const marksRequestRef = useRef<{ id: number; path: string; vaultId: string } | null>(null);
  const marksRequestIdRef = useRef(0);

  useEffect(() => {
    dispatch({ type: "marks/loadStarted" });

    if (!vaultId || !activeDocument || !isTextContextDocument(activeDocument)) {
      if (marksRequestRef.current) {
        readerCache.releaseMarksInFlight(marksRequestRef.current.vaultId, marksRequestRef.current.path, MARKS_REQUEST_REFERRER);
      }
      marksRequestRef.current = null;
      dispatch({ type: "marks/loadSkipped" });
      return undefined;
    }

    let cachedMarks = readerCache.getMarks(vaultId, activeDocument.path);
    const queryEntry = getMarksQueryEntry(queryClient, vaultId, activeDocument.path);
    const missingQueryEntry = {
      annotations: cachedMarks.annotations.hit ? undefined : queryEntry.annotations,
      bookmarks: cachedMarks.bookmarks.hit ? undefined : queryEntry.bookmarks,
    };
    if (missingQueryEntry.annotations !== undefined || missingQueryEntry.bookmarks !== undefined) {
      readerCache.setMarks(vaultId, activeDocument.path, missingQueryEntry);
      cachedMarks = readerCache.getMarks(vaultId, activeDocument.path);
    }

    if (cachedMarks.annotations.hit && cachedMarks.bookmarks.hit) {
      writeMarksQueryEntry(queryClient, vaultId, activeDocument.path, {
        annotations: cachedMarks.annotations.value,
        bookmarks: cachedMarks.bookmarks.value,
      });
      dispatch({
        type: "marks/loadSucceeded",
        annotations: cachedMarks.annotations.value,
        bookmarks: cachedMarks.bookmarks.value,
      });
      let cancelled = false;
      emitReaderPerf({
        kind: "sidecar_hydration_started",
        path: activeDocument.path,
        reason: "revalidate",
        resource: "marks",
        vaultId,
      });
      readerCache
        .revalidateMarks(vaultId, activeDocument.path)
        .then((outcome) => {
          if (cancelled || !outcome) return;
          const settledOutcome: SettledMarksOutcome = {
            annotations: {
              data: outcome.annotations.data,
              error: outcome.annotations.error ? hydrationErrorMessage(outcome.annotations.error, "annotations") : "",
            },
            bookmarks: {
              data: outcome.bookmarks.data,
              error: outcome.bookmarks.error ? hydrationErrorMessage(outcome.bookmarks.error, "bookmarks") : "",
            },
          };
          writeMarksQueryEntry(queryClient, vaultId, activeDocument.path, {
            annotations: outcome.annotations.error ? undefined : settledOutcome.annotations.data,
            bookmarks: outcome.bookmarks.error ? undefined : settledOutcome.bookmarks.data,
          });
          if (outcome.annotations.error) {
            emitReaderPerf({
              kind: "sidecar_hydration_error",
              path: activeDocument.path,
              reason: "annotations",
              resource: "annotations",
              vaultId,
            });
          }
          if (outcome.bookmarks.error) {
            emitReaderPerf({
              kind: "sidecar_hydration_error",
              path: activeDocument.path,
              reason: "bookmarks",
              resource: "bookmarks",
              vaultId,
            });
          }
          dispatch({ type: "marks/loadSettled", outcome: settledOutcome });
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }

    if (marksRequestRef.current) {
      readerCache.releaseMarksInFlight(marksRequestRef.current.vaultId, marksRequestRef.current.path, MARKS_REQUEST_REFERRER);
    }
    const requestId = marksRequestIdRef.current + 1;
    marksRequestIdRef.current = requestId;
    marksRequestRef.current = { id: requestId, path: activeDocument.path, vaultId };
    const hydrationStartedAt = performance.now();
    emitReaderPerf({
      kind: "sidecar_hydration_started",
      path: activeDocument.path,
      reason: "load",
      resource: "marks",
      vaultId,
    });

    readerCache
      .loadMarks(vaultId, activeDocument.path, { referrer: MARKS_REQUEST_REFERRER })
      .then((outcome) => {
        if (marksRequestRef.current?.id !== requestId) return;
        if (
          (outcome.annotations.error && isAbortLikeError(outcome.annotations.error)) ||
          (outcome.bookmarks.error && isAbortLikeError(outcome.bookmarks.error))
        ) {
          return;
        }
        const settledOutcome: SettledMarksOutcome = {
          annotations: {
            data: outcome.annotations.data,
            error: outcome.annotations.error ? hydrationErrorMessage(outcome.annotations.error, "annotations") : "",
          },
          bookmarks: {
            data: outcome.bookmarks.data,
            error: outcome.bookmarks.error ? hydrationErrorMessage(outcome.bookmarks.error, "bookmarks") : "",
          },
        };
        writeMarksQueryEntry(queryClient, vaultId, activeDocument.path, {
          annotations: outcome.annotations.error ? undefined : settledOutcome.annotations.data,
          bookmarks: outcome.bookmarks.error ? undefined : settledOutcome.bookmarks.data,
        });
        emitReaderPerf({
          kind: "marks_hydration_ms",
          path: activeDocument.path,
          resource: "marks",
          value: performance.now() - hydrationStartedAt,
          vaultId,
        });
        if (outcome.annotations.error) {
          emitReaderPerf({
            kind: "sidecar_hydration_error",
            path: activeDocument.path,
            reason: "annotations",
            resource: "annotations",
            vaultId,
          });
        }
        if (outcome.bookmarks.error) {
          emitReaderPerf({
            kind: "sidecar_hydration_error",
            path: activeDocument.path,
            reason: "bookmarks",
            resource: "bookmarks",
            vaultId,
          });
        }
        dispatch({ type: "marks/loadSettled", outcome: settledOutcome });
      })
      .finally(() => {
        if (marksRequestRef.current?.id === requestId) {
          marksRequestRef.current = null;
        }
      });

    return () => {
      if (marksRequestRef.current?.id === requestId) {
        readerCache.releaseMarksInFlight(vaultId, activeDocument.path, MARKS_REQUEST_REFERRER);
        marksRequestRef.current = null;
      }
    };
  }, [activeDocument?.path, activeDocument?.renderer, queryClient, readerCache, vaultId]);

  const updateActiveMarksCache = (entry: Partial<MarksCacheEntry>) => {
    if (!vaultId || !activeDocument || !isTextContextDocument(activeDocument)) return;
    readerCache.setMarks(vaultId, activeDocument.path, entry);
    writeMarksQueryEntry(queryClient, vaultId, activeDocument.path, entry);
  };

  const value = useMemo<MarksContextValue>(
    () => ({
      ...state,
      clearActiveHighlight: () => dispatch({ type: "activeHighlight/cleared" }),
      cancelPendingSelection: () => dispatch({ type: "pendingSelection/cancelled" }),
      primeMarksCache: (targetVaultId, path, entry) => {
        readerCache.setMarks(targetVaultId, path, entry);
        writeMarksQueryEntry(queryClient, targetVaultId, path, entry);
      },
      resetMarks: () => {
        if (marksRequestRef.current) {
          readerCache.releaseMarksInFlight(marksRequestRef.current.vaultId, marksRequestRef.current.path, MARKS_REQUEST_REFERRER);
        }
        marksRequestRef.current = null;
        readerCache.clearMarks();
        clearMarksQueries(queryClient);
        dispatch({ type: "marks/reset" });
      },
      setActiveAnnotationId: (value) => dispatch({ type: "activeAnnotationId/changed", value }),
      setActiveBookmarkId: (value) => dispatch({ type: "activeBookmarkId/changed", value }),
      setAnnotationComment: (value) => dispatch({ type: "annotationComment/changed", value }),
      setAnnotationError: (value) => dispatch({ type: "annotationError/changed", value }),
      setAnnotations: (annotations) => {
        updateActiveMarksCache({ annotations });
        dispatch({ type: "annotations/replaced", annotations });
      },
      setAnnotationSaving: (value) => dispatch({ type: "annotationSaving/changed", value }),
      setBookmarkColor: (value) => dispatch({ type: "bookmarkColor/changed", value }),
      setBookmarkError: (value) => dispatch({ type: "bookmarkError/changed", value }),
      setBookmarks: (bookmarks) => {
        updateActiveMarksCache({ bookmarks });
        dispatch({ type: "bookmarks/replaced", bookmarks });
      },
      setBookmarkMessage: (value) => dispatch({ type: "bookmarkMessage/changed", value }),
      setBookmarkSaving: (value) => dispatch({ type: "bookmarkSaving/changed", value }),
      setPendingSelection: (selection) => dispatch({ type: "pendingSelection/changed", selection }),
      startPendingSelection: (selection) => dispatch({ type: "pendingSelection/started", selection }),
      markAnnotationSaved: (annotations, savedId) => {
        updateActiveMarksCache({ annotations });
        dispatch({ type: "annotation/saveSucceeded", annotations, savedId });
      },
      markBookmarkSaved: (bookmarks, savedId) => {
        updateActiveMarksCache({ bookmarks });
        dispatch({ type: "bookmark/saveSucceeded", bookmarks, savedId });
      },
    }),
    [activeDocument, queryClient, readerCache, state, vaultId],
  );

  return <MarksContext.Provider value={value}>{children}</MarksContext.Provider>;
}

export function useMarks() {
  const context = useContext(MarksContext);
  if (!context) {
    throw new Error("useMarks must be used inside MarksProvider");
  }
  return context;
}
