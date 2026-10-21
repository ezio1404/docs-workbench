import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import type { TLShape } from "tldraw";

import type { Citation } from "@/lib/api";

// One card model for every page that talks to the Board. A card's citation
// lives in shape.meta.citation (meta is free-form JSON, so no props migration);
// meta.path stays alongside it, so boards saved before citations still load and
// the rail / "Open in Reader" keep one source of truth for the path.

export type CitationOrigin = "reader" | "search" | "ask" | "compare" | "board";

export type BoardCitation = {
  kind: "doc" | "passage";
  path: string;
  heading?: string | null;
  heading_slug?: string | null;
  line?: number | null;
  page?: number | null;
  quote?: string | null;
  engine?: string | null;
  origin: CitationOrigin;
  added_at?: string;
};

export function readCitation(shape: TLShape | undefined): BoardCitation | null {
  const meta = shape?.meta as { citation?: BoardCitation; path?: unknown } | undefined;
  if (meta?.citation && typeof meta.citation.path === "string") return meta.citation;
  return typeof meta?.path === "string" ? { kind: "doc", path: meta.path, origin: "board" } : null;
}

export const citationKey = (citation: BoardCitation) => `${citation.path}#${citation.heading_slug ?? ""}`;

export function citationFromRetrieval(citation: Citation, origin: CitationOrigin): BoardCitation {
  return {
    kind: "passage",
    path: citation.path,
    heading: citation.heading,
    heading_slug: citation.heading_slug,
    line: citation.line,
    page: citation.page,
    quote: citation.snippet,
    engine: citation.engine,
    origin,
  };
}

// Back to Ask's grounding contract: a doc card grounds on its path alone.
export function citationToRetrieval(citation: BoardCitation, rank: number): Citation {
  return {
    path: citation.path,
    heading: citation.heading ?? null,
    heading_slug: citation.heading_slug ?? null,
    heading_line: null,
    line: citation.line ?? 1,
    page: citation.page ?? null,
    snippet: citation.quote || citation.heading || citation.path,
    source: "board",
    engine: citation.engine || "board",
    confidence: null,
    score: 0,
    rank,
    version: null,
  };
}

/** A batch of cards for the Board: a question note wired to them, or a frame around them. */
export type BoardDrop = { citations: BoardCitation[]; note?: string; frame?: string };

// Hand-offs between routes sit in sessionStorage (like the Reader's
// pending-open), so a reload between sending and arriving doesn't lose them.
function takeSession<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw) window.sessionStorage.removeItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function putSession(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage disabled or full: the navigation still happens, the hand-off is lost.
  }
}

// Pages -> Board. The Board is a separate route, so drops wait here until the
// Board drains them after its board has loaded.
const DROPS_KEY = "docs-workbench.board.inbox.v1";

export function takeBoardDrops() {
  return takeSession<BoardDrop[]>(DROPS_KEY) ?? [];
}

export function useSendToBoard() {
  const navigate = useNavigate();
  return useCallback(
    (drop: BoardDrop) => {
      if (drop.citations.length === 0) return;
      const added_at = new Date().toISOString();
      const drops = takeBoardDrops();
      drops.push({ ...drop, citations: drop.citations.map((citation) => ({ ...citation, added_at })) });
      putSession(DROPS_KEY, drops);
      void navigate({ to: "/board" });
    },
    [navigate],
  );
}

// Drag type for a vault path dragged from the explorer tree onto the Board.
export const BOARD_DRAG_TYPE = "application/x-docs-workbench-path";

// Board -> Search / Compare / Ask. Introduced while the Board was a standalone
// route: arriving from it mounted the workspace shell, whose restore (scan
// restore, Ask's context reset) overwrote the basket, the scope and the
// grounding. The shell now stays mounted, but the hand-off is kept: the route
// applies it once it reports urlSyncReady, the same point the Reader takes its
// pending open.
export const BOARD_HANDOFF = {
  ask: "docs-workbench.board.ask.v1",
  compare: "docs-workbench.board.compare.v1",
  search: "docs-workbench.board.search.v1",
} as const;
export type AskHandoff = { citations: Citation[]; prompt: string };
export type CompareHandoff = { paths: string[] };
export type SearchHandoff = { path: string; heading: string | null };

export function handOff(key: (typeof BOARD_HANDOFF)[keyof typeof BOARD_HANDOFF], value: AskHandoff | CompareHandoff | SearchHandoff) {
  putSession(key, value);
}

export function useArrivalHandoff<T>(key: string, ready: boolean, apply: (value: T) => void) {
  const applyRef = useRef(apply);
  applyRef.current = apply;
  useEffect(() => {
    if (!ready) return;
    const value = takeSession<T>(key);
    if (value) applyRef.current(value);
  }, [key, ready]);
}
