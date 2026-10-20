import { useCallback, useEffect, useRef, useState } from "react";
import { getSnapshot, loadSnapshot, type Editor } from "tldraw";

import { createBoardVersion, deleteBoard, getBoard, restoreBoardVersion, saveBoard, type BoardDoc } from "@/lib/api";
import { ApiError } from "@/lib/openapiClient";

export type BoardSaveState =
  | { kind: "new" } // untouched board, nothing on disk yet
  | { kind: "loading" } // a board is being opened; the canvas is read-only meanwhile
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "conflict" } // another tab saved since we loaded
  | { kind: "error"; message: string };

// Mirrors boards.py _NAME_RE so a bad name fails here with a readable message.
export const BOARD_NAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9 _.-]{0,78}[A-Za-z0-9_-])?$/;
export const BOARD_NAME_HINT = "Use letters, numbers, spaces, - _ . (not ending in a space or dot)";

const AUTOSAVE_DELAY_MS = 1000;
const AUTHORED_TYPES = new Set(["shape", "binding", "page", "asset", "document"]);
const lastBoardKey = (vaultId: string) => `docs-workbench.board.last.v1:${vaultId}`;

function readLastBoard(vaultId: string) {
  try {
    return window.localStorage.getItem(lastBoardKey(vaultId));
  } catch {
    return null;
  }
}

function rememberBoard(vaultId: string, name: string) {
  try {
    window.localStorage.setItem(lastBoardKey(vaultId), name);
  } catch {
    // Only a convenience: the board itself is safe in the vault.
  }
}

const FRESH_PREFIX = "untitled ";
const isFreshName = (name: string) => name.startsWith(FRESH_PREFIX);

function freshBoardName() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${FRESH_PREFIX}${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}`;
}

const asSnapshot = (editor: Editor) => getSnapshot(editor.store) as unknown as Record<string, unknown>;

// Owns the board's lifecycle on disk: autosave ~1 s after the last edit,
// conflict-checked by revision; reopen the last board per vault; open / new /
// save-as / versions. Loads run inside mergeRemoteChanges so they don't trip
// the user-change listener and immediately autosave what was just loaded.
export function useBoardPersistence(editor: Editor | null, vaultId: string) {
  const [name, setName] = useState(() => readLastBoard(vaultId) ?? freshBoardName());
  const [state, setState] = useState<BoardSaveState>(() => (readLastBoard(vaultId) ? { kind: "loading" } : { kind: "new" }));

  const stateRef = useRef(state);
  stateRef.current = state;
  const nameRef = useRef(name);
  const revisionRef = useRef(""); // "" = not on disk yet (next save creates it)
  const dirtyRef = useRef(false);
  const conflictRef = useRef(false);
  const savingRef = useRef<Promise<void> | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const emptySnapshotRef = useRef<ReturnType<typeof getSnapshot> | null>(null);

  const setBoardName = (next: string) => {
    nameRef.current = next;
    setName(next);
  };

  const save = useCallback(async (): Promise<void> => {
    window.clearTimeout(timerRef.current);
    if (savingRef.current) await savingRef.current; // one save at a time
    if (!editor || !dirtyRef.current || conflictRef.current) return;
    dirtyRef.current = false;
    setState({ kind: "saving" });
    const run = (async () => {
      try {
        const result = await saveBoard(vaultId, nameRef.current, asSnapshot(editor), revisionRef.current);
        revisionRef.current = result.revision;
        rememberBoard(vaultId, nameRef.current);
        if (dirtyRef.current) {
          setState({ kind: "dirty" });
          timerRef.current = window.setTimeout(() => void save(), AUTOSAVE_DELAY_MS);
        } else {
          setState({ kind: "saved", at: result.updated_at });
        }
      } catch (error) {
        dirtyRef.current = true;
        if (error instanceof ApiError && error.status === 409) {
          conflictRef.current = true;
          setState({ kind: "conflict" });
        } else {
          setState({ kind: "error", message: (error as Error).message });
        }
      }
    })();
    savingRef.current = run;
    await run;
    savingRef.current = null;
  }, [editor, vaultId]);

  const apply = useCallback(
    (board: BoardDoc) => {
      if (!editor) return;
      editor.store.mergeRemoteChanges(() => {
        loadSnapshot(editor.store, board.snapshot as Parameters<typeof loadSnapshot>[1]);
      });
      editor.clearHistory(); // undo must not step back into the previous board
      revisionRef.current = board.revision;
      dirtyRef.current = false;
      conflictRef.current = false;
      setBoardName(board.name);
      rememberBoard(vaultId, board.name);
      setState({ kind: "saved", at: board.updated_at });
    },
    [editor, vaultId],
  );

  const startFresh = useCallback(() => {
    if (!editor || !emptySnapshotRef.current) return;
    const empty = emptySnapshotRef.current;
    editor.store.mergeRemoteChanges(() => loadSnapshot(editor.store, empty));
    editor.clearHistory();
    revisionRef.current = "";
    dirtyRef.current = false;
    conflictRef.current = false;
    setBoardName(freshBoardName());
    setState({ kind: "new" });
  }, [editor]);

  // Opening replaces the whole store when the board arrives, so anything drawn
  // while it was in flight would be silently dropped (and a late load also
  // cleared a conflict raised meanwhile). The canvas is read-only until then.
  const loadBoard = useCallback(
    async (fetchBoard: () => Promise<BoardDoc>) => {
      if (!editor) return;
      const before = stateRef.current;
      setState({ kind: "loading" });
      editor.updateInstanceState({ isReadonly: true });
      // Unlock before the state change, not in a finally: apply()'s store
      // updates render synchronously, and that render's effects (the Board's
      // inbox drain) would otherwise create shapes on a read-only canvas, which
      // tldraw silently drops.
      let board: BoardDoc;
      try {
        board = await fetchBoard();
      } catch (error) {
        editor.updateInstanceState({ isReadonly: false });
        setState(before);
        throw error;
      }
      editor.updateInstanceState({ isReadonly: false });
      apply(board);
    },
    [apply, editor],
  );

  const open = useCallback(
    async (target: string) => {
      await save();
      await loadBoard(() => getBoard(vaultId, target));
    },
    [loadBoard, save, vaultId],
  );

  const newBoard = useCallback(async () => {
    await save();
    startFresh();
  }, [save, startFresh]);

  // Save-as / rename: the current canvas goes to a new board file. A board that
  // was never saved is simply renamed; an autosaved "untitled …" draft is moved
  // (old file deleted) so naming a draft doesn't leave a stray copy behind. A
  // board that already had a real name keeps it — that's a copy ("save as").
  const saveAs = useCallback(
    async (target: string) => {
      if (!editor || target === nameRef.current) return;
      if (!BOARD_NAME_RE.test(target)) throw new Error(BOARD_NAME_HINT);
      if (!revisionRef.current) {
        setBoardName(target);
        if (dirtyRef.current) await save();
        return;
      }
      await save();
      const previous = nameRef.current;
      try {
        const result = await saveBoard(vaultId, target, asSnapshot(editor), "");
        revisionRef.current = result.revision;
        setBoardName(target);
        if (isFreshName(previous)) await deleteBoard(vaultId, previous).catch(() => undefined);
        rememberBoard(vaultId, target);
        setState({ kind: "saved", at: result.updated_at });
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          throw new Error(`A board named "${target}" already exists`);
        }
        throw error;
      }
    },
    [editor, save, vaultId],
  );

  const resolveConflict = useCallback(
    async (choice: "theirs" | "mine") => {
      const current = await getBoard(vaultId, nameRef.current);
      if (choice === "theirs") {
        apply(current);
        return;
      }
      revisionRef.current = current.revision; // overwrite with this tab's canvas
      conflictRef.current = false;
      dirtyRef.current = true;
      await save();
    },
    [apply, save, vaultId],
  );

  const saveVersion = useCallback(
    async (message: string) => {
      await save();
      if (!revisionRef.current) throw new Error("Draw something first: the board isn't saved yet");
      return createBoardVersion(vaultId, nameRef.current, message);
    },
    [save, vaultId],
  );

  const restore = useCallback(
    async (versionId: number) => {
      await save();
      await loadBoard(() => restoreBoardVersion(vaultId, nameRef.current, versionId, revisionRef.current));
    },
    [loadBoard, save, vaultId],
  );

  // Mount: capture the empty document (used by "New board"), then reopen the
  // last board for this vault, or start a fresh one if it is gone.
  useEffect(() => {
    if (!editor) return;
    emptySnapshotRef.current = getSnapshot(editor.store);
    const last = readLastBoard(vaultId);
    if (!last) return undefined;
    let live = true;
    editor.updateInstanceState({ isReadonly: true }); // see loadBoard
    // Unlock first (see loadBoard), then apply the outcome.
    const settle = (outcome: () => void) => {
      if (!live) return;
      editor.updateInstanceState({ isReadonly: false });
      outcome();
    };
    getBoard(vaultId, last).then(
      (board) => settle(() => apply(board)),
      (error) =>
        settle(() => {
          if (error instanceof ApiError && error.status === 404) startFresh();
          else setState({ kind: "error", message: (error as Error).message });
        }),
    );
    return () => {
      live = false;
    };
  }, [apply, editor, startFresh, vaultId]);

  // Autosave: only user edits to the document (not camera/selection, not loads),
  // and only to records a person actually authors. tldraw writes a `user`
  // presence record right after a load; counting it made merely opening a board
  // rewrite its file (and two tabs opening one board would conflict).
  useEffect(() => {
    if (!editor) return undefined;
    return editor.store.listen(
      ({ changes }) => {
        const touched = [
          ...Object.values(changes.added),
          ...Object.values(changes.updated).map(([, to]) => to),
          ...Object.values(changes.removed),
        ];
        if (!touched.some((record) => AUTHORED_TYPES.has(record.typeName))) return;
        dirtyRef.current = true;
        if (conflictRef.current) return;
        setState((prev) => (prev.kind === "dirty" ? prev : { kind: "dirty" }));
        window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => void save(), AUTOSAVE_DELAY_MS);
      },
      { source: "user", scope: "document" },
    );
  }, [editor, save]);

  // Leaving: warn on unsaved work when the tab closes; flush when the route
  // unmounts (SPA navigation keeps JS alive, so the request completes).
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current && !savingRef.current) return;
      void save();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      void save();
    };
  }, [save]);

  return { name, state, open, newBoard, saveAs, resolveConflict, saveVersion, restore, saveNow: save };
}
