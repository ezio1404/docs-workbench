import { TLINSTANCE_ID, type Editor } from "tldraw";

import { currentPen, setBoardUi, useBoardUi } from "@/features/board/boardUiStore";
import { registerInkStamp } from "@/features/board/ink";

// Wires the per-user board UI store into a mounted editor, outside React:
// - grid mode (snap) follows the stored toggle; tldraw's own toggle (menu /
//   Ctrl+') writes back, so either path persists. A board load also carries
//   the saved session's isGridMode (a "remote" change) — the user's
//   preference wins over it;
// - the paper tint is a data attribute on tldraw's container (CSS swaps the
//   background token);
// - new shapes get the current pen stamped into meta.ink.
// Returns the teardown (tldraw calls it when the editor unmounts).
export function attachBoardUi(editor: Editor) {
  const container = editor.getContainer();
  const apply = (state = useBoardUi.getState()) => {
    if (editor.getInstanceState().isGridMode !== state.grid) editor.updateInstanceState({ isGridMode: state.grid });
    container.dataset.boardTint = state.paperTint ? "on" : "off";
  };
  apply();
  const unsubscribeStore = useBoardUi.subscribe((state, prev) => {
    if (state.grid !== prev.grid || state.paperTint !== prev.paperTint) apply(state);
  });
  const gridChange = (changes: { updated: Record<string, unknown> }) => {
    const pair = changes.updated[TLINSTANCE_ID] as [{ isGridMode: boolean }, { isGridMode: boolean }] | undefined;
    return pair && pair[0].isGridMode !== pair[1].isGridMode ? pair[1].isGridMode : null;
  };
  const stopUser = editor.store.listen(
    ({ changes }) => {
      const next = gridChange(changes);
      if (next !== null && next !== useBoardUi.getState().grid) setBoardUi({ grid: next });
    },
    { source: "user", scope: "session" },
  );
  const stopRemote = editor.store.listen(
    ({ changes }) => {
      if (gridChange(changes) !== null) queueMicrotask(() => apply());
    },
    { source: "remote", scope: "session" },
  );
  const disposeStamp = registerInkStamp(editor, currentPen);
  return () => {
    unsubscribeStore();
    stopUser();
    stopRemote();
    disposeStamp();
  };
}
