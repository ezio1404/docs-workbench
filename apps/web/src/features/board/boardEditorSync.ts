import { type Editor } from "tldraw";

import { currentPen, useBoardUi } from "@/features/board/boardUiStore";
import { registerInkStamp } from "@/features/board/ink";

// Wires the per-user board UI store into a mounted editor, outside React:
// - the paper tint is a data attribute on tldraw's container (CSS swaps the
//   background token);
// - new shapes get the current pen stamped into meta.ink.
// Returns the teardown (tldraw calls it when the editor unmounts).
export function attachBoardUi(editor: Editor) {
  const container = editor.getContainer();
  const apply = (state = useBoardUi.getState()) => {
    container.dataset.boardTint = state.paperTint ? "on" : "off";
  };
  apply();
  const unsubscribeStore = useBoardUi.subscribe((state, prev) => {
    if (state.paperTint !== prev.paperTint) apply(state);
  });
  const disposeStamp = registerInkStamp(editor, currentPen);
  return () => {
    unsubscribeStore();
    disposeStamp();
  };
}
